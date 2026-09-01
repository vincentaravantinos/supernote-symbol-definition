# PLAN — CR-046: adapt to Chauvet 3.29.43/2.26.40 Beta permission system

Implements REQ-170 (request needed permission before an operation that
requires it) and REQ-180 (clean abort + message on denial, plugin stays
usable). Also bumps `sn-plugin-lib` to the version this build's release
notes call out (0.1.65, already inside our `^0.1.43` range).

## Steps

- [x] 1. `package.json`: bump `"sn-plugin-lib": "^0.1.43"` →
      `"^0.1.65"`. Run `yarn upgrade sn-plugin-lib --latest` (per the
      release notes) so `node_modules` actually holds 0.1.65 — currently
      installed is 0.1.43.
      Done: no yarn.lock in this project, so used `npm install
      sn-plugin-lib@0.1.65` instead — confirmed installed.
- [x] 2. `src/constants.ts`: add the two permission-name constants used by
      the new SDK call (`PERM_FILE_WRITE = 'plugin.permission.FILE:WRITE'`,
      `PERM_FILE_DELETE = 'plugin.permission.FILE:DELETE'`), grouped near
      the other SDK-facing constants (e.g. next to `ELEMENT_TYPES`).
- [x] 3. New file `src/logic/permissions.ts`: `ensureWritePermission():
      Promise<string | null>`. For each of the two permissions in turn:
      `hasPermission` first (skip the prompt if already granted), else
      `requestPermission` with one shared description explaining both are
      needed to define/reference/rename terms. Returns `null` if both end
      up granted, else a user-facing message naming what was declined —
      matching the `resultMessage` shape every `index.ts` handler already
      uses for its other failure paths. Never throws — an SDK-side error
      from `hasPermission`/`requestPermission` itself is treated the same
      as "not granted" (denial message), not surfaced as a crash.
- [x] 4. `src/index.ts`: import `ensureWritePermission`. Call it, right
      after the busy guard is acquired, in the four handlers that reach a
      blocking write: `handleLassoButton` (covers Define/Redefine, Insert
      Reference-via-lasso, Assign Definition, Find Usages — all routed
      through this one function), `handleSidebarButton` (Insert
      Reference-via-sidebar), `handleInspectOrphansButton`, and
      `handleRepairButton`. On a non-null result, set `resultMessage` to
      it and `return` (same early-exit shape those handlers already use
      for e.g. "Cannot get current file path."), skipping the rest of the
      handler's work.
      `onMotionUp`'s opportunistic, fire-and-forget `markOrphanInstance`
      call is deliberately **not** gated — it already silently no-ops and
      logs on any failure (never surfaces an error, never blocks
      navigation), so a permission failure there falls into that same
      existing catch path with no new code needed. The user-facing,
      blocking fix for anything that opportunistic pass misses is already
      "Repair Terms" (`handleRepairButton`), which *is* gated.

Build/deploy: type-check clean, `./buildPlugin.sh` succeeded, `.snplg`
pushed to device (`/sdcard/MyStyle/term_definition.snplg`). Awaiting
on-device install + validation.

## B-075 fix (found during validation above)

- [x] 5. `PluginConfig.json`: add `"uses-permissions":
      ["plugin.permission.FILE:WRITE", "plugin.permission.FILE:DELETE"]`
      — required before `requestPermission` will work at all (see
      DIAGNOSTIC.md). Also remove the B-075 checkpoint logging added to
      `src/logic/permissions.ts` and `src/index.ts` once the fix is
      confirmed on-device (bug-investigation.md step 10).

## B-076 fix (found during validation above)

Simplification vs. DIAGNOSTIC.md's proposal: instead of a
`PluginManager.init()` + `registerPluginLifeListener` startup hook (an
API this codebase has never used, with undocumented timing relative to
the first tap), memoize the permission-check *promise itself* in
`permissions.ts`. Every caller — the four write handlers and
`onMotionUp`'s tap path — calls the same exported function; the first
call actually does the native check/request work and every concurrent
or later call (including every subsequent tap) just awaits that same
resolved promise. Same "request once, cache the result" outcome, zero
new API surface, no ordering assumptions to get wrong.

- [x] 6. `PluginConfig.json`: add `"plugin.permission.FILE:READ"` to
      `uses-permissions`, alongside WRITE/DELETE.
- [x] 7. `src/constants.ts`: add `PERM_FILE_READ =
      'plugin.permission.FILE:READ'`.
- [x] 8. `src/logic/permissions.ts`: add `PERM_FILE_READ` to the
      permission list. Rename `ensureWritePermission` →
      `ensureNotePermission` (it now covers read too) and memoize its
      result: a module-level `let pending: Promise<string | null> |
      null` — the exported function returns `pending` if already set,
      otherwise creates and stores the check/request promise before
      returning it. A denial is cached too (not retried every call) —
      consistent with REQ-180's "cleanly aborted" contract; the user can
      always retry via a fresh plugin launch if they change their mind
      via device settings mid-session (accepted staleness tradeoff, see
      DIAGNOSTIC.md).
- [x] 9. `src/index.ts`: rename the four existing call sites to
      `ensureNotePermission`. Add a fifth call in `onMotionUp`, right
      after the `isAwaitingInput()` guard and before `ensurePageLoaded`
      (the first read in the tap path) — on a non-null result, show it
      via `showResultMessage` and return, same "declined" contract as
      the button handlers instead of silently swallowing it.
- [x] 10. First on-device retest didn't confirm cleanly — added
      checkpoint logging (per bug-investigation.md step 3) and found a
      second, deeper bug: `getElements` succeeds but strips `userData`
      from every element, a Ratta-side platform defect (see B-076,
      SDK_DOC.md, FEEDBACK.md). Not fixable from plugin code. Removed
      DIAGNOSTIC.md and the temporary logs (bug-investigation.md step
      10) now that the finding is confirmed and durably recorded.

## Status (2026-09-01)

REQ-170/REQ-180 (steps 1-9) are implemented and build/deploy-clean.
B-075 (permission not declared) is fixed and confirmed on-device. B-076
turned out to be a separate, Ratta-side `userData` round-trip bug —
parked, not fixable here. **This CR/Feature is paused pending a Ratta
SDK/firmware fix**: TC-039's decline-path (step 2) is still "not run",
and Insert Reference can't be fully validated cross-page until `userData`
round-trips correctly. Resume by re-running TC-039 and retrying Insert
Reference once a new build addresses the `userData` bug; if that clears
it, proceed to Feature step 6-8 (test cases, wrap-up) without further
code changes expected.

## Notes

- Runtime semantics of `hasPermission`/`requestPermission` (whether an
  existing install gets auto-granted, whether "always allow" survives a
  relaunch) are undocumented beyond the SDK's own doc-comment — validated
  on-device in Implementation step 4/5, not assumed here.
