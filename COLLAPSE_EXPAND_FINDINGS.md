# Findings from collapse_expand (B-017, B-018, CR-004) — for review here

Written 2026-09-18 while working a separate plugin (`collapse_expand`),
sibling to this one via `supernote-plugin-template`. Four SDK-behavior
findings came out of that session's B-017/B-018 investigations and
CR-004. The durable, general form of each is already in the **shared**
`SDK_DOC.md`/`CORNER_CASES.md`/`FEEDBACK.md` (symlinked here too, so
already visible) — this file is the pointer + a checklist of what's
still worth specifically checking in *this* codebase, since this
project's own code wasn't inspected in depth during that session.

## 1. Write calls can report success without the change landing

Confirmed on-device for `PluginFileAPI.deleteElements`, `modifyElements`,
and `PluginCommAPI.batchUpdatePageElements` — not limited to batches, a
plain single-element `modifyElements` call reproduced it too. See
CORNER_CASES.md → "A write call's reported success doesn't mean it
actually applied — even a single-target one".

**Check here:** this codebase's own `PluginFileAPI.insertElements` /
`modifyElements` / `deleteElements` call sites (CR-046 lists them across
define, reference, rename, orphan recovery/repair — a large surface).
Any of them that gate a later decision on the reported `success` flag
alone (especially anything with its own crash-safety "backup before
delete" ordering, per CR-045's own note about that doctrine) is a
candidate for the same class of bug that caused B-018: a silently-
reverted flag or backup made the *next* interaction do the wrong thing,
not the operation that actually failed. Worth an explicit audit pass,
not just a spot-check — this was invisible in `collapse_expand` until
directly instrumented.

## 2. `PluginCommAPI.reloadFile()` can hang indefinitely

No error, no timeout, confirmed via a log line placed immediately after
the call that simply never printed. See SDK_DOC.md → "`reloadFile`
discards unsaved strokes; `insertElements` doesn't round-trip" (the hang
note is appended there) and CORNER_CASES.md → "An SDK call can hang
forever".

**Check here:** any `reloadFile()` call site — test removing it
entirely before defensively wrapping it in a timeout; on the current
SDK build several previously-assumed-necessary calls turned out to be
dead weight (removed cleanly in `collapse_expand`). Only wrap-with-
timeout the ones testing shows are still genuinely required.

## 3. `alert()` silently no-ops while `showPluginView()` is active

Every action invoked *after* the busy/working view is already shown had
its own failure-path `alert()` calls silently swallowed — this was true
in `collapse_expand` for a long time before being caught. See
SDK_DOC.md → "Non-blocking UI: only your own plugin view" (this line
was already documented there before this session, just not
consistently applied in the code).

**Check here:** the one `alert()` call found so far
(`src/logic/symbolTable.ts:391`, "Symbol table was missing and has been
rebuilt...") — trace whether a busy view could be showing at that call
site. Given this codebase's much larger `showPluginView`/
`closePluginView` surface (25+ call sites in `src/index.ts` alone, per a
quick grep), there may be more `alert()` calls elsewhere worth the same
check, or other user-facing dialogs with the same suppression risk.

## 4. `showPluginView()`/`closePluginView()` resolve to a plain `boolean`, not `{success, result}`

Confirmed against `NativePluginManager`'s own type declaration. This
codebase's own call sites don't check `.success` on the result (mostly
`try {...} catch {}` or `.catch(() => {})`, ignoring the resolved value
entirely) — so it doesn't have `collapse_expand`'s specific mistake, but
it also currently gets no signal at all if one of these calls resolves
to `false`. Not urgent, but worth knowing given how many call sites this
codebase has (`B-063`, `B-065`, `B-060` all already investigate
`closePluginView`/touch-input timing issues from a different angle —
this is a related but distinct fact about the return shape itself).

## What's NOT included here

The already-independently-tracked touch-wedging issue (`B-065`, two
plugin-view cycles landing close together) is the same general SDK
behavior `collapse_expand`'s own investigation initially (wrongly)
suspected before finding the real cause — no new information for that
one, this codebase already has it well covered.
