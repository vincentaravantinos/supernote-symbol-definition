# Architectural Decisions

---

## 2026-06-22 — Go to definition via finger-tap only; no lasso-button secondary path

**Decision**: the only "go to definition" trigger is a finger-tap on a
reference link (detected via the motion listener). No lasso-button secondary
path ("Go to Definition" button) was shipped.

**Alternatives rejected**:
- *Lasso SD_REF + button*: implemented and confirmed working, but discarded
  as redundant. The native stroke link already navigates on tap; the highlight
  fires concurrently via the motion listener. Adding a button just for the
  highlight is unnecessary complexity.

**Consequence**: two lasso-toolbar buttons instead of three (Define Symbol,
Rename Symbol). The motion listener + refRectCache handles the highlight path
entirely.

---

## 2026-06-22 — Symbol table stored in a native file, not in the note

**Decision**: the symbol table is stored as JSON in a native file via a custom
`SDFileStorage` native module (`fileStorage.ts`), not inside the `.note` file.

**Alternatives rejected**:
- *Tagged STROKE carrier on page 0*: originally implemented; caused B-001
  (`std::out_of_range` crash from stale `numInPage`) and B-002 (second define
  overwrote first symbol). The carrier pattern is fragile because numInPage is
  volatile after any insert/delete.
- *TEXT element carrier*: not attempted; `getElements` was believed to omit
  TEXT elements at the time (that belief has since been corrected — TEXT and
  GEO are both returned — but the file-storage approach is simpler regardless).

**Consequence**: the symbol table survives note sharing/reinstall only if the
plugin is installed on the receiving device. The self-heal scan
(`buildTableFromScan` in `symbolTable.ts`) can reconstruct it from the
`SD_DEF`/`SD_REF` stroke tags already embedded in the note.

---

## 2026-07-03 — SD_DEFMARK annotation located via getElements scan, not numInPage

**Decision**: the ≜ TEXT element marking a definition (`SD_DEFMARK:<id>`) is
found at rename/cleanup time by calling `getElements` on the definition page
and filtering for the matching `userData` prefix. Its `numInPage` is not
stored in the symbol table.

**Alternatives rejected**:
- *Store numInPage in the symbol table*: numInPage is volatile — any insert or
  delete on the page can shift it, making the stored value silently wrong. The
  scan approach is immune to this drift.

**Consequence**: rename and cleanup each pay one extra `getElements` call on
the definition page to locate the marker. Acceptable: `getElements` is already
called on that page during the same operation for stroke resolution.

---

## 2026-07-06 — All getElements calls deferred to ACTION_UP (finger-up)

**Decision**: the motion listener handler does no element work on `action=0`
(finger-down). `onMotionDown` only records the current page and file. All
`getElements` calls — via `ensurePageLoaded` and `sweepActiveHL` — happen in
`onMotionUp`, triggered by `action=1` (finger-up).

**Alternatives rejected**:
- *Return early on page-change at DOWN time (v1)*: failed because
  `getCurrentPageNum()` still returns the old page at `action=0` time during a
  swipe. The native code has started modifying the element list but not yet
  updated the page counter, so the page-change guard never fires.
- *Time-based debounce after page-change detection (v2)*: failed because the
  debounce window (1000 ms) expired before the next gesture in normal use, and
  `getCurrentPageNum()` at DOWN time still saw the same (old) page for a fresh
  swipe. All three crash sites (tombstones 33–35) share the same native offset.

**Consequence**: ref-tap detection and cache warming are both deferred to
finger-up. For taps this is imperceptible. The down-time page/file recording
ensures we can distinguish a tap (page unchanged at UP) from a navigation
gesture (page changed at UP) without any polling or debounce.

---

## 2026-06-22 — Symbols are purely visual; no OCR name extraction

**Decision**: symbols carry no text name. The internal `SD_DEF:<id>` tag stores
only the ID. The symbol picker shows ink previews; users recognise their own
handwriting. `recognizeElements` is not called during Define or Redefine.

**Alternatives rejected**:
- *OCR-derived name at Define time*: `recognizeElements` returned unreliable
  results for short identifier-like handwriting (e.g. returned `"an"` for a
  test sample), with a ~2.4 s latency penalty. Even accurate OCR would require
  a confirm step since misrecognitions silently corrupt the symbol table.
- *User-typed name via a text field*: no keyboard/text-input API exists in the
  plugin SDK.

**Consequence**: the symbol table `SymbolRecord` has no `name` field. The
picker (Phase 3) must show visual ink previews rather than a text list. The
"Rename" button is more accurately a "Redefine" — it replaces ink content, not
a name string.

---

## 2026-07-12 — Orphan inspector (F-006) is a text list, no thumbnails or navigation

**Decision**: "Inspect Orphaned References" presents a plain text list grouped
by symbol id (reference count + page numbers). Selecting a group does not
navigate anywhere and no ink preview is shown.

**Alternatives rejected**:
- *Ink preview per group*, generated fresh from a surviving reference's own
  strokes (the original definition is gone, so there's no def-time capture to
  reuse). Rejected: `generateLassoPreview` requires an active lasso on the
  *currently displayed* page, so a preview per group would mean navigating to
  that reference's page and running the lasso pipeline once per orphan group
  during the scan — slow, and the lasso pipeline has its own landscape-mode
  hang risk (SDK_DOC.md).
- *Navigate to a reference on selection*, mirroring "Go to definition".
  Rejected: there is no SDK API to change the note's current page from plugin
  code. "Go to definition" only appears to navigate because the *user's own
  tap* on a native stroke link triggers navigation; the plugin merely detects
  that (motion listener) and polls for arrival. There is no reference-side
  equivalent to tap from inside a modal plugin view.

**Consequence**: the feature is read-only and page-number-based; the user
manually turns to the listed page and recognizes their own ink. Tracked as
BACKLOG F-007 to revisit if Ratta ever exposes a navigation API — which would
also let "Go to definition" drop its reliance on the user's own tap.

---

## 2026-07-12 — Merge "Rename Symbol" into "Define Symbol" (one lasso button)

**Decision**: drop the separate "Rename Symbol" button and its two-phase
pending-state flow. "Define Symbol" now detects redefinition automatically:
if the lasso selection contains anything tagged as an existing definition
(the ≜ marker, a TEXT element, and/or `SD_DEF`/`SD_DEFM`-tagged strokes),
every stroke in the selection — tagged or not — becomes the new definition
content; otherwise it's a fresh definition. Inspired by collapse_expand's
simpler "lasso the icon + other strokes = those strokes are the name"
pattern.

**Alternatives rejected**:
- *Keep two buttons*: rejected per the user's own motivation — fewer lasso
  menu entries. Also removes an entire two-press state machine
  (`_pendingRename`) for free.
- *Require the old definition ink to still be present*: this was the
  original assumption (`renameAction.ts`'s guard bailed if no `def`/`defm`
  strokes were found) and shipped once, then broke immediately on the
  erase-old-ink-first workflow: the user is expected to be able to erase the
  old ink by hand, write new ink in its place, and lasso just the ≜ marker
  with the new ink. Fixed by only bailing when *both* the old strokes and
  the marker are missing — the marker alone is sufficient proof the symbol
  still exists. This was a missed case in the initial design, not a
  deliberate trade-off; recorded here so the constraint (marker survival is
  the real signal, not old-ink survival) doesn't get re-broken later.

**Consequence**: `findDefSymbolId` now scans TEXT elements for the `defmark`
tag, not just STROKE elements for `def`/`defm` — the ≜ marker is the only
reliable signal once old ink is erased. `renameAction.ts` itself needed no
other changes: it already re-resolves state from the def page independently
of what was in the triggering lasso, so both the erase-first and
lasso-everything-together workflows (and lassoing only *part* of the old ink
to shorten a definition) all funnel through the same unchanged logic.

---

## 2026-07-12 — Go-to-definition shows the existing busy overlay and takes the busy lock

**Decision**: `onMotionUp`'s go-to-definition path now shows the same
"Working…" overlay used by Define/Use Symbol/Inspect Orphans for the
duration of `goToDefWithHighlight`, and acquires/releases the
`acquireBusy()`/`releaseBusy()` lock around it.

**Alternatives rejected**:
- *Visual feedback only, leave the busy lock alone*: considered and
  rejected. `goToDefWithHighlight` was the only mutating flow that never
  took the lock — a quiet gap, since nothing else was telling the user to
  wait, so the odds of a colliding tap/press were low. Once the UI is
  explicitly asking the user to wait, silently allowing another operation to
  interleave writes with it (the exact corruption risk `busy.ts` was written
  to prevent) would make the "Working…" box a lie. Closed both at once
  rather than leaving the gap for a future bug report.

**Consequence**: a tap that lands while another busy-guarded operation is
running is now silently skipped (`acquireBusy()` returns false) instead of
racing with it — matches the existing silent-skip behavior of the
`_highlightInFlight` guard already at the top of `onMotionUp`, no new
user-facing error surface added.

---

## 2026-07-13 — Definition marker switched from ≜ to ≝

**Decision**: `DEFMARK_GLYPH` changed from ≜ (triangle over a bar) to ≝
("def" over a bar), on both the toolbar icon (a pre-rendered PNG, no risk)
and the on-page marker (live `textContentFull` in a TEXT element, rendered
by the device's own font engine at runtime — real risk of an unsupported
glyph rendering as a blank box).

**Alternatives rejected**:
- *Plain ASCII `"def"` text*, guaranteed to render since regular text
  already works everywhere in this plugin. Rejected as the *first* choice,
  not permanently: ≜ (U+225C) already ships and renders correctly, and ≝
  (U+225D) is the immediately adjacent codepoint in the same
  rarely-implemented Unicode block, making it reasonably likely a font
  supporting one supports the other. Confirmed working on-device before
  committing to it — plain text remained the fallback if it hadn't been.

**Consequence**: existing notes keep their already-inserted ≜ markers
(no retroactive migration — cosmetic-only, since identification is via the
`SD_DEFMARK:` tag prefix, not the displayed glyph). New and redefined
symbols get ≝. `DEFMARK_OFFSET_X` (6px) added to nudge the marker further
from the definition's strokes — ≝'s "def" text sits visually closer to its
own left edge than ≜'s triangle did, so the same anchor offset that worked
for the triangle read as too tight for the new glyph.

---

## 2026-07-13 — Orphan report page appends at the end of the note, never mid-note

**Decision**: "Inspect Orphans" generates its report as a new page appended
to the *end* of the note (`insertNotePage(notePath, page: total, ...)`),
never adjacent to wherever the user currently is, even though that would
have been more convenient and the SDK technically allows an arbitrary
insertion index.

**Alternatives rejected**:
- *Insert next to the user's current page*: rejected after code inspection
  showed this plugin has no mechanism to survive it safely. Page
  insertion/deletion shifts every later page's real index, but `healTable`
  only ever checks a symbol's *stored* `defPage`/`ref.page` for its tag —
  there is no re-anchoring by tag scan anywhere in the codebase. A shift
  makes `healTable` look on the wrong (stale) page, find nothing, and
  silently drop the symbol from the table, even though the ink is intact
  a page over. Appending at the end triggers this class of bug on *every*
  use of the feature instead of only rarely (a user manually inserting a
  page). Filed as `BUGS/B-013.md` — a real, pre-existing defect, not
  specific to this feature, but this feature would have made it common
  instead of rare if it inserted anywhere else.
- *A separate note file* (`createNote`): rejected — no plugin API exists to
  open a note the plugin just created, so the user would have to hunt for
  it in their file browser, the exact "can't navigate there" problem this
  feature exists to solve. Untested bonus risk: whether a text link whose
  `destPath` differs from the file it lives in even navigates correctly.

**Consequence**: the report page is purely additive — nothing else in the
note shifts, so B-013 cannot be triggered by generating a report, no matter
how many times it's regenerated. SPEC.md's "Known v1 limitation" bullet,
which had claimed page shifts are "auto-repaired," is corrected to describe
the actual (unrepaired) behavior, cross-referencing B-013.

---

## 2026-07-14 — B-013 fix: two-stage reconciliation, not a page-count heuristic

**Decision**: `healTable` keeps its existing per-symbol/per-ref
stored-position check as a fast first pass (unchanged cost on the common
case). On a miss, it runs a full `scanTags` — memoized so it happens at
most once per `healTable` call, not once per missed item — and re-anchors
the symbol by id using the scan's current position, rather than assuming
deletion.

**Alternatives rejected**:
- *Compare a stored page count to the current count, and only do the
  expensive scan when they differ.* This was the initial proposal. Rejected
  once it became clear it only detects one specific *cause* of a shift
  (page insertion/deletion) — a cut-and-paste of a definition to a
  different page leaves the page count unchanged while still invalidating
  the stored position, so this heuristic would silently miss exactly the
  case it needed to catch. The existing stored-position check doesn't have
  this blind spot: it directly tests the invariant that actually matters
  ("is the tag where the table says it is"), regardless of what caused it
  not to be.

**Consequence**: no new persisted field (`pageCount` was dropped along with
the rejected heuristic). Detection is by symptom (position mismatch), not
by inferring a plausible cause, so it's immune to relocation mechanisms
not yet imagined, not just the ones considered while designing the fix.

---

## 2026-07-22 — Drop the rename confirmation dialog (F-008 reversed)

**Decision**: removed the "This will rename the symbol" OK/Cancel prompt
(F-008, shipped earlier the same day) and the "Symbol renamed."
success popup — a redefine now proceeds silently, the same as a fresh
definition.

**Why now**: F-008 was requested before the definition underline (F-011)
existed. Once ink for both definitions and references is visually
underlined and the button is labeled "Define/Rename Symbol", the
confirmation no longer adds information the user doesn't already have at
a glance — it became pure friction.

**Alternatives rejected**:
- *Keep the dialogs, mitigate the side effect instead* (B-026): both
  native dialogs turned out to let the pen's EMR contact on their buttons
  leak through as a stray ink mark on the page underneath (touch and pen
  are independent input layers on this hardware). A snapshot-before/after
  cleanup was implemented and worked, but removing the dialogs outright
  is strictly simpler and removes the failure mode entirely rather than
  papering over it on every use.

**Consequence**: B-026 is resolved by elimination, not by the cleanup
code — that code was removed along with the dialogs it was protecting
(dead code otherwise). If a future feature reintroduces a blocking
native dialog in this flow, the same pen-leak mechanism applies and the
same snapshot-before/after technique is the known fix.

---

## 2026-07-27 — Timeout guard kept permanently around the CR-003 removeNotePage call, despite an unconfirmed, non-reproducing root cause (B-030)

**Decision**: `generateOrphanReport`'s stale-report-removal branch (CR-003)
races `PluginFileAPI.removeNotePage` against a 10-second timeout and logs
`[B-030]` checkpoints immediately before and after, even though a clean
on-device retest of the exact original scenario completed in 41ms with no
issue, and B-030 (the bug that motivated this) stays open/Pending rather
than closed.

**Alternatives rejected**:
- *Remove the guard now that it isn't reproducing*: rejected — the
  original hang was observed once, its cause was never confirmed (whether
  `removeNotePage` itself hung, or something else silently swallowed an
  error), and it's the only place in the codebase that removes a note's
  actual last page with nothing else queued to mutate the note
  afterward — a narrow, easy-to-miss condition if it ever recurs.

**Consequence**: this `removeNotePage` call site is deliberately
inconsistent with every other one in the codebase (no timeout, no
checkpoint logging) — that asymmetry is intentional, not an oversight, and
should not be "cleaned up" for consistency without first checking
`BUGS/B-030.md`. Revisit removing the guard only once B-030 has either
recurred (confirming and letting a real fix be scoped) or been open long
enough with zero recurrence that the risk is judged negligible.

---

## 2026-07-27 — Orphan-warning tag format changed to include refId, no migration (B-034)

**Decision**: the `SD_WARN` tag now carries both the symbol id and the
reference instance id (`SD_WARN:<symbolId>:<refId>`, was
`SD_WARN:<symbolId>`), so "already warned" tracking is per reference
instance rather than per symbol. No migration for markers already placed
by a pre-fix build — they simply stop being recognized as the `warn`
kind (fall through to `unknown`) and won't be swept, though nothing
inserts a duplicate at their exact same spot either.

**Alternatives rejected**:
- *Migrate existing `SD_WARN:<symbolId>` tags on read*: rejected as
  unnecessary complexity for a v1 plugin with no released users yet —
  only affects test notes created before this fix, on the one device
  this has been tested on so far.

**Consequence**: any note carrying pre-fix warning markers may show a
duplicate marker the next time an affected page is checked, until the
stale one is erased by hand. Worth reconsidering a migration path (or a
one-time cleanup pass) before an actual release, if by then existing
users' notes could carry the old tag format.

---

## 2026-07-27 — Copy-paste disambiguation only guarantees same-page detection (CR-006)

**Decision**: `healTable`'s new duplicate-reference disambiguation
(CR-006) catches a copy-pasted duplicate for certain when it lands on the
same page as the reference it was copied from (reusing a read `healTable`
already does — no new I/O). A duplicate pasted onto a *different* page is
only caught opportunistically, when a full note-wide scan already runs
for some unrelated reason (something else confirmed moved) in that same
call — not guaranteed on the next operation.

**Alternatives rejected**:
- *Always run a full note-wide scan to catch cross-page duplicates
  exhaustively*: rejected — `healTable` is deliberately structured as a
  cheap stage-1 check that only escalates to an expensive full-note scan
  (`scanTags`) when something is confirmed stale, specifically to avoid
  paying full-scan cost on every operation on a long note. Guaranteeing
  cross-page detection would mean forcing that expensive scan on every
  single call, undoing the reason that split exists.

**Consequence**: a copy-pasted duplicate on a different page from its
original may take multiple operations (until some other heal reason
triggers a full scan) to actually get disambiguated, rather than the
very next one. Same-page — the realistic common case (pasting near where
you're already working) — is always caught on the next operation.

## 2026-07-27 — `modifyElements` on a stroke link split into two calls (CR-006)

**Decision**: disambiguating a duplicate reference rewrites the
`reflink` element's tag and the strokes its `controlTrailNums` lists in
**two separate** `modifyElements` calls (strokes first, then the link
alone), not one combined batch.

**Alternatives rejected**:
- *One combined `modifyElements([linkEl, ...strokeEls])` call*: this was
  the first implementation and failed on-device with error 502
  ("Invalid element index for the link. Corresponding element not
  found."), even though every element in the batch was confirmed real
  and current via a fresh `getElements` read immediately beforehand. Two
  other theories were tried and ruled out first (the triggering lasso
  still open during the mutation; passing a spread copy instead of
  mutating the fetched object in place) before targeted logging isolated
  it to the batching itself — see `SDK_DOC.md`.

**Consequence**: documented as a general SDK caution (`SDK_DOC.md`) —
any future code that needs to modify a link alongside elements its own
fields reference should split the calls defensively, not just for this
one case.

## 2026-07-28 — Redefine batches per-reference writes by page, not across pages (CR-007)

**Decision**: `renameAction`'s reference-update loop groups `sym.refs`
by page and batches each group's insert/delete/link calls into one
round trip per group — but different pages' groups still run fully
sequentially, not in parallel.

**Alternatives rejected**:
- *Cross-page parallelism (`Promise.all` across page-groups)*: considered
  first, since references are often spread across several pages and
  this project has a genuine multi-core device (Supernote A5X, quad-core
  Cortex-A35). Rejected without implementation — whether the *host's*
  request handling actually processes concurrent native calls in
  parallel, or serializes them behind an internal lock, is unknown (the
  host is closed-source), and this project has repeatedly hit real bugs
  from touching the same page concurrently from two places (B-007,
  B-008, B-024, B-027). Redundancy elimination (this decision) was
  measured first instead of guessing parallelism would help — it alone
  cut a 6-reference redefine from 141.6s to 23.3s (list below), enough
  to defer the riskier option indefinitely rather than reach for it
  speculatively.
- *`replaceElements` instead of `insertElements`+`deleteElements`*: tried
  on-device (constructing the full desired page content from the
  existing `getElements` read, minus removed elements, plus new ones,
  passed to `replaceElements` in one call instead of two). Fails with
  the same error 502 as `modifyElements` batching a stroke-link with its
  covered strokes (see `SDK_DOC.md`) — confirmed the call fails
  atomically before any mutation, so no data was lost, but it cannot
  substitute for the insert/delete pair here. Reverted.

**Consequence**: a redefine with references clustered on very few pages
(the common case) gets most of the available win from batching alone.
References spread across many distinct pages would benefit further from
parallelism, but that remains deferred — pick it back up only if a
future case shows batching-alone isn't enough, and validate the host's
actual concurrent-request behavior on-device before trusting it, not by
assumption.

---

## 2026-07-30 — healTable never deletes on an inconclusive scan (B-038)

**Decision**: `scanTags`/`healTable` now distinguish a *conclusive* "not
found anywhere" from an *inconclusive* one (scan gave up early because
`getElements` kept failing, even after bounded retries). A symbol/ref is
only ever deleted from the table on a conclusive result; an inconclusive
one keeps the existing record untouched and logs a warning instead.

**Alternatives rejected**:
- *Just add retries, no inconclusive-tracking*: retries alone fix
  transient one-off blips but not a durable failure — confirmed on-device
  that a corrupted note's `getElements` can fail deterministically on the
  same pages across many separate calls spanning tens of seconds (SDK
  error 1207, "page does not exist," for pages the user confirmed are
  real and visible). Retries alone would still eventually delete real
  content on such a note.
- *Trust "page doesn't exist" (1207) as always genuine*: previously
  assumed reliable (B-015: a real "past the end" response resolves in
  ~13ms). Now disproven — 1207 was returned repeatedly for real, existing
  pages on a note that had been through many `removeNotePage`/
  `insertNotePage` cycles, most likely a host-side page-count desync
  (reported to Ratta, see `FEEDBACK.md`).

**Consequence**: on a note whose page-count bookkeeping is durably wrong,
genuinely-deleted symbols/refs can no longer be confirmed deleted and
persist as unusable entries in the table/picker until the underlying
condition clears — a known, accepted cost, since the alternative (silent
deletion of real content) is strictly worse.

---

## 2026-07-30 — Generation token, not unconditional reclaim, for the busy guard (B-039)

**Decision**: `busy.ts`'s `acquireBusy()` returns a generation token;
`releaseBusy(token)` only clears the guard if the token still matches the
current generation; each toolbar handler gates its entire `finally`-block
cleanup (busy release, `setIdle`, `closePluginView`) behind
`isCurrent(token)`. A superseded invocation's own cleanup becomes a safe
no-op instead of clobbering whatever a newer invocation has since set up.

**Alternatives rejected** (in the order tried, all confirmed wrong
on-device, not just in reasoning):
- *`PluginManager.addPluginLifeListener({onStop})`*: assumed the SDK
  would notify the plugin when the host tears down its view. Confirmed
  via a clean, unconfounded repro that this event never fires for a
  screen-sleep-triggered teardown.
- *Unconditional reclaim on any second toolbar press*: assumed a second
  press could only reach JS after the previous invocation's view was
  already torn down (the toolbar doesn't respond while genuinely busy).
  Wrong — teardown can happen mid-heal-pass too, and background native
  calls aren't gated by view visibility; this let a second invocation run
  concurrently with a still-genuinely-running one, recreating the
  B-007/B-008/B-024/B-027 concurrent-native-call race class.
- *Conditional reclaim only, no generation token*: only reclaim when the
  previous invocation is specifically caught awaiting the picker/message
  (provably unrecoverable). Correct in principle, but resolving that
  Promise lets the old invocation's own code keep running, and its
  `finally` block clobbered the new invocation's state (the new
  "Working…" overlay never appeared because the superseded invocation's
  `setIdle()` ran right after).

**Consequence**: every toolbar handler now threads a token from
`acquireBusy()` through its watchdog and `finally` block, slightly more
verbose than a plain boolean guard, but the four-revision failure history
above shows the simpler variants each had a real, confirmed-on-device
failure mode.

---

## 2026-07-30 — pickerBridge syncs a newly-registered listener immediately (B-022)

**Decision**: `pickerBridge.ts`'s `setPickerListener(fn)` calls `fn()`
once immediately upon registration, not just stores it for the next
`setState` call. This guarantees `App.tsx` renders whatever state
already exists the moment it finishes mounting, regardless of how long
that took or how many state changes happened before it was ready to
listen.

**Alternatives rejected** (both confirmed wrong on-device before this):
- *Bounded double-`requestAnimationFrame` wait before `showPluginView()`*
  (B-022's original 2026-07-27 fix, re-tried first here): only helps an
  *already-mounted* component's render-commit timing. Confirmed on-device
  this recurrence wasn't that — the component wasn't mounted at all yet
  — so this had no effect.
- *Poll `hasListener()` with a fixed timeout, re-`showBusy()` once true*:
  the right idea, wrong shape — required guessing a timeout, and the
  actual mount time (confirmed up to tens of seconds on a cold plugin
  process) exceeded every timeout tried. Also would have needed
  duplicating the same wait at every call site.
- Root cause, confirmed by directly comparing two button presses in the
  same session: **not** specific to any one call site. Whichever
  operation happens to be the *first* plugin interaction after a fresh
  process start hits the unmounted-listener gap; every later press in
  the same process sees the listener already registered. Explains why
  this symptom's whole history (dating to 2026-07-27) read as
  non-deterministic — it depends on which operation a user happens to
  try first, not on the operation itself.

**Consequence**: fixes the mechanism once, for every current and future
call site, instead of per-call-site timing workarounds. No polling, no
timeout to tune.

---

## 2026-07-31 — "Find Usages" trigger: lasso + button, not a picker (CR-002)

**Decision**: "Find Usages" is triggered by lassoing a symbol's
definition (selection must include its ≝ marker, same recognition
Redefine uses) plus a new lasso-toolbar button — not a sidebar button
that opens a symbol picker.

**Alternatives rejected**:
- *Sidebar button + picker* (like "Use Defined Symbol"): would need a
  new picker UI flow for a case that already has a simpler answer —
  the user is typically looking at the specific symbol's definition
  already when they want to know where it's used, so lassoing it
  directly needs no separate selection step.
- *Native context menu*: the original request said "context menu," but
  no such mechanism is documented for this SDK (no mention in
  SDK_DOC.md) — only lasso+button and sidebar buttons exist as trigger
  surfaces today.

**Consequence**: reuses `findDefSymbolId` (already used by Redefine) to
identify the symbol from the lasso selection — no new selection UI code
at all.

## 2026-07-31 — "Find Usages" report always uses single-group row truncation (CR-002)

**Decision**: `usagesReport.ts` renders its one symbol's usages using
the same row-truncation arithmetic `orphanReport.ts`'s B-040 branch
uses, but takes that path unconditionally — there's no "cap by whole
groups" step, since a usages report only ever has exactly one group
(the symbol itself).

**Alternatives rejected**:
- *Reuse `generateOrphanReport`'s whole-groups-cap loop generalized to
  a list of one*: unnecessary — a list-of-one whole-groups cap either
  always fits (making the loop redundant) or never fits (immediately
  falling through to the exact same single-group path anyway).

**Consequence**: found one bug from this reuse that the original B-040
code never hit — the row-truncation arithmetic assumed it was only ever
reached once a group was *already known* not to fit whole (guaranteeing
`fittableRows < refs.length`), which doesn't hold when this path is
taken unconditionally. Fixed by capping the loop bound to
`refs.length` explicitly rather than relying on that inherited
precondition.

**Deferred**: extracting a shared helper for this duplicated
orchestration (and for the old-report-page removal/shift logic both
report types need) was deliberately postponed until this feature was
confirmed working on-device — see `PLAN.md`'s step 9 at the time (now
removed after CR-002 closed); revisit if picked up later.

---

## 2026-07-31 — Force healTable's full scan on redefine and "Find Usages" only (B-046, B-047)

**Decision**: `healTable`/`ensureHealthy` gained an explicit
`{forceFullScan?: boolean}` option, defaulting to off. Redefine
(`src/index.ts`, only when it's actually a redefine — `symbolId`
truthy — not a fresh Define) and `usagesReport.ts`'s "Find Usages"
(always) pass `true`; every other caller keeps the default.

**Alternatives rejected**:
- *Change `healTable`'s default to always run the full scan*: this is
  exactly what the 2026-07-27 decision above (CR-006) rejected — it
  would tax every operation on a long note (e.g. "Use Defined Symbol")
  with full-note-scan cost to guard against a class of bug that only
  two specific operations are actually exposed to. Rejected again for
  the same reason.
- *A cheaper heuristic that predicts when a cross-page duplicate might
  exist, to avoid scanning unless needed*: no such signal exists — a
  copy-paste happens entirely outside the plugin's view (no clipboard
  hook), so the only way to know a duplicate might exist elsewhere is
  to actually look. Detection *is* the scan; there's no cheaper proxy
  for it.

**Consequence**: redefine now costs one additional full-note scan
(roughly `pages × 10-50ms` based on this session's observed
`getElements` latency) on top of its existing work — accepted, since
redefine already tolerates 10-15 seconds for a handful of references
(REQ-047) and is a deliberate, infrequent action, not a fast/frequent
one. No cost added to any other operation. Implementation was already
close to free: `healTable`'s duplicate-check logic already consulted
`scan.reflinksByTag` whenever `scan` happened to be populated (falling
back to a same-page-only check otherwise) — forcing `getScan()` once,
eagerly, was enough to make every downstream check use the full,
cross-page-aware view; no change needed to that logic itself.

---

## 2026-07-31 — Refuse redefine/Find Usages on a duplicated definition; don't disambiguate it (B-048)

**Decision**: a definition duplicated via copy-paste (more than one
physical `def`-tagged instance for one symbol id) is treated as a
conflict to refuse, not something to silently disambiguate or guess
at. `scanTags` now records every page a `def`-kind anchor stroke is
seen on per id (`defTagPagesById`); `healTable`/`ensureHealthy` surface
symbol ids with more than one such page as `duplicateDefs`. Redefine
and "Find Usages" both already force the full scan (B-046/B-047) and
check it — refusing with an error naming the pages found, before
touching any content, if the target symbol is duplicated. "Use Defined
Symbol" deliberately left unchecked: it doesn't force a full scan
today (kept fast — REQ-025), and inserting a reference doesn't corrupt
anything by itself; the actual risk is redefine, which is already
caught.

**Alternatives rejected**:
- *Disambiguate definitions the way CR-006 does for references*: wrong
  model — duplicate references are independent, valid instances (each
  really does refer to the symbol); two definitions for one id are
  not both "real" in the same sense. There's no principled way to pick
  which one is authoritative without the user's input, so the plugin
  shouldn't guess (confirmed on-device: `renameAction` guessing wrong
  corrupted both copies — see `BUGS/B-048.md`).
- *Check for duplication in "Use Defined Symbol" too*: would require
  forcing a full scan on a fast, frequently-used operation that
  currently doesn't need one (REQ-025). Rejected since inserting a
  reference doesn't itself corrupt anything — the danger is
  specifically redefine acting on an ambiguous definition, which stays
  caught regardless.

**Consequence**: detection cost is close to zero — it reuses the exact
scans B-046/B-047 already force, just adding one more cheap in-memory
check on data already gathered. A duplicated symbol can still be
inserted as a reference via "Use Defined Symbol" without warning; the
user only finds out when they try to redefine it or run "Find Usages"
— an accepted gap given the alternative's cost.

---

## 2026-07-31 — "Recover an orphaned symbol" triggered by lassoing the reference itself (CR-004)

**Decision**: the trigger is lassoing one of an orphaned symbol's own
references (no new ink) and pressing "Define/Rename Symbol" — the
plugin recognizes the orphan because its symbol id simply isn't in the
table (already pruned by `healTable`), and recreates the definition
from a *copy* of the lassoed reference's own ink.

**Alternatives rejected** (in order explored):
- *Draw new ink anywhere, offer to redefine an orphan if one exists*:
  detecting "does an orphan exist" for every single Define/Rename press
  would require a full-note scan on every press, including totally
  unrelated fresh definitions — a real, ongoing cost to the plugin's
  fastest write path, for a check usually irrelevant.
- *Maintain a session-scoped "known orphans" list, updated only as a
  side effect of the automatic ⚠ check and orphan report generation*:
  avoids the per-press scan cost, but reintroduces the exact class of
  staleness/exhaustiveness tradeoff CR-004's design discussion worked
  through at length, plus a genuinely hard sub-problem: previewing a
  *known* orphan in a picker needs its ink rendered, but
  `generateLassoPreview` only captures the currently *displayed* page,
  and an orphan discovered via a note-wide report scan is usually on a
  different page than wherever the report was generated from.
- *Render a lightweight vector preview from raw stroke point data
  instead of a PNG screenshot*: would work uniformly regardless of
  which page the orphan is on, but requires a new native dependency
  (no SVG/canvas library exists in this project today), working
  against this plugin's deliberate minimal-native-footprint build
  (unused `.so` files are stripped from every package to keep it
  small).
- Switching the trigger to "lasso the reference itself" made all three
  problems disappear at once: no scan needed to detect eligibility
  (a plain table lookup, already available), no "which orphan"
  ambiguity to resolve via a list (the user's own selection *is* the
  answer), and no preview problem (nothing needs previewing — the
  user is already looking at the ink in question).

**Consequence**: `recoverOrphanAction.ts` is a fairly small, self-
contained action reusing `findOrphanedReferences` (once, only when
this specific recovery is invoked) and `buildStrokeLinkEl` — no new
scanning/caching infrastructure, no new native dependency. A new
confirm/cancel UI mode was added to `pickerBridge.ts`/`App.tsx` (the
existing "message" mode only had a single OK button) so the user is
told what's about to happen before anything is created.

---

## 2026-08-01 — Repair a stale reference link by delete+recreate, not in-place rewrite (CR-015)

**Decision**: when `healTable`'s re-anchor scan (B-013) finds a
definition has moved to a different page, the affected references'
stroke-links are repaired by deleting the stale link element and
inserting a freshly built replacement (`buildStrokeLinkEl`) — not by
rewriting the existing link's `destPage` field in place via
`modifyElements`.

**Alternative considered**: `modifyElements` on the existing link
element, changing only `link.destPage`. Rejected per explicit user
direction: rewriting an existing element in place has "consistently
failed in the past" in this codebase's experience (`modifyElements` is
only proven here for `userData` edits — `disambiguateDuplicateRef` —
never for link geometry/target fields), so it wasn't to be trusted
without cause. Delete+recreate instead reuses an already-proven
pattern: `renameAction.ts` already deletes and rebuilds every
reference's link on every redefine (backing REQ-046), so the CR-015
repair path introduces no new SDK capability, only a new trigger for
an existing, exercised operation.

**Consequence**: `repairMovedDefinitionLink` (`symbolTable.ts`) mirrors
`disambiguateDuplicateRef`'s structure — takes the ref's already-
fetched page elements, finds the stale link by tag, and does
delete-then-insert. Scoped to only run for a symbol whose `defPage` was
just found to have moved in that same `healTable` call, so the common
case (nothing moved) costs nothing extra.

---

## 2026-08-01 — Highlight is a plugin-view overlay, not note geometry (CR-018)

**Decision**: the temporary go-to-definition highlight is now a React
Native overlay shown via the plugin's own view (`PluginManager.
showPluginView()`), not a GEO element inserted into and later deleted
from the note. Per explicit user direction: the underlying motivation
is that a purely transient visual indicator shouldn't be persisted as
real content in the note file at all, even though the GEO-element
approach worked correctly — not a performance or crash-risk argument
(an earlier framing of mine that overstated the user's actual reason
and was corrected).

**Consequence — accepted a real behavior change**: since the only
non-blocking UI surface (`showPluginView()`) captures all touches
across the whole screen (confirmed via `SDK_DOC.md` and this plugin's
own existing dialogs), the highlight is now modal — any tap dismisses
it, same as the existing message/confirm dialogs, and the note isn't
interactable until then. This replaces the old behavior where the note
stayed fully usable and only a *settled tap* (detected by the on-page
motion listener) swept the highlight. REQ-033 was amended and REQ-034
added to reflect this.

**Race avoided — generation counter**: since another operation can
start while a highlight is still showing (REQ-034), and REQ-034
requires that operation to proceed without a "Busy" message, the busy
token is released right after navigation, before the highlight-wait
begins. That opens a window where a stale, resumed
`showHighlightAndAwaitDismiss` call could close the *new* operation's
plugin view out from under it once its own await resolves — the same
race class already established by B-032/B-039. Guarded the same way
`busy.ts`'s `isCurrent(token)` already does: a module-level
`_hlGeneration` counter, bumped synchronously by
`dismissHighlightIfShowing()` before its resolve's continuation can
possibly run, so a preempted `showHighlightAndAwaitDismiss` call can
tell it's no longer current and skips its own cleanup.

**Consequence — units pitfall found and fixed**: first on-device
attempt positioned the highlight visibly wrong (shifted down-right,
oversized) — traced to `getPageSize()`/`emrBboxToScreenRect` producing
physical pixels while React Native `View` styles are density-
independent pixels (~1.4125 ratio on the test device, matching
`PixelRatio.get()`). Documented in `SDK_DOC.md` since every other
on-screen element in this plugin either renders natively (already
correct units) or centers itself (sidesteps the issue) — this is the
first place a React element needed to align with a specific
note-content location.

**Also removed**: `_activeHLPage`/`sweepActiveHL` (nothing to track
once the highlight isn't note content — a dismissing tap is now
consumed by the overlay itself, never reaching the note's own motion
listener), and every defensive `sweepHLOnPage` call in `defineAction.ts`/
`useSymbolAction.ts`/`renameAction.ts`/`recoverOrphanAction.ts` (existed
only to clean up leftover highlight geometry before mutating a page —
moot once nothing writes one going forward). `sweepHLOnPage` itself is
kept, called once from `navigateToDefinition`, purely to clean up any
stale GEO highlight left over from a note used with a pre-CR-018 build.

---

## 2026-08-03 — Definition content is a new tag kind, not a symbol-table field (CR-025)

**Decision**: a symbol's "definition content" (ink assigned separately
from its own name ink) is identified purely by a new stroke tag
(`SD_DEFCONTENT:<id>`), resolved on demand by scanning the symbol's
current `defPage` — the same page its own name ink lives on. No new
field was added to `SymbolTable` to track where content lives.

**Alternatives rejected**:
- *A separate stored page hint* (mirroring `defPage`/`refPage`, which
  exist because a definition's or reference's ink can independently end
  up on a different page than where it started): rejected as
  unnecessary for v1 — assigning content requires lassoing the new ink
  together with the symbol's own ≝ marker, which is only possible if
  both are already on the same page. So a definition's content can
  always be found by scanning that same page, no separate hint needed.

**Consequence — known v1 limitation accepted**: if a definition's
content ink is later relocated off that page by hand (cut-paste), it
isn't tracked/re-anchored the way `defPage`/`refPage` already are
(CR-015/B-013). Logged as `CRS/CR-026.md` (follow-up CR, not attempted
here) once this was actually hit in practice during validation.

---

## 2026-08-03 — N-rect spotlight rendering generalized via grid-partition, not special-cased (CR-025)

**Decision**: `App.tsx`'s highlight rendering was rewritten from a
hand-coded 4-band single-rect layout to a general grid-partition
function: collect every distinct x/y boundary across however many rects
are showing, then dim every resulting cell whose center isn't inside
any of them. Works uniformly for 1 rect (subsuming the old 4-band case)
or 2 (the new name+content spotlight, CR-025's REQ-108/109).

**Alternatives rejected**:
- *Keep the 4-band code for the single-rect case, add separate logic
  for two rects*: rejected — two independent rendering paths for what
  is fundamentally the same "dim everything outside these clear
  windows" problem, doubling the surface area for rendering bugs for no
  real benefit.
- *Per-rect grey border outline* (inherited from CR-018): looked wrong
  once two rects can sit close together or overlap (both were widened
  to enclose the ≝ marker, see below) — each rect's own border cut
  visibly across the other's interior. Removed entirely; the dim/clear
  contrast alone conveys the spotlighted windows.

**Consequence**: both the name-rect and content-rect are widened to
include the ≝ marker before being returned (`unionRect`), so the two
windows read as clearly connected to the same symbol rather than two
arbitrarily-placed boxes.

---

## 2026-08-03 — Unassigning/superseding definition content strips the tag, never deletes the ink (CR-025, found during validation)

**Decision**: whenever a symbol's definition content is unassigned
(REQ-116) or partially replaced by a reassignment that doesn't reselect
all of the old content, the old content strokes that drop out of
content status have their tag stripped (`el.userData = ''` via
`modifyElements`, the same in-place-retag pattern already proven by
`disambiguateDuplicateRef`) — they are never deleted. New `SPEC.md`
REQ-119 makes this an explicit, standing contract, not just an
implementation detail.

**Alternatives rejected**:
- *Delete the superseded content strokes* (the original implementation,
  matching how `renameAction.ts` already unconditionally deletes a
  redefined symbol's old *name* ink, reused or not): explicitly
  rejected by the user on-device (TC-028's 8b) — deleting a symbol's
  *name* ink on redefine is fine because that old identity is meant to
  be fully discarded, but definition content is closer to arbitrary
  standalone notes the user drew, which they may still want even after
  it stops being "this symbol's definition." The two operations
  deliberately behave differently for this reason — this is not an
  inconsistency to "clean up" later.

**Consequence**: the same fix was needed a second time in
`recoverOrphanAction.ts`, which could otherwise resurface old content
tagged for a recovered symbol's id (found via `resolveSymbolElementsOnPage`
matching purely by id, no liveness check) — same strip-not-delete
pattern applied there too, before REQ-114 could be confirmed passing.

---

## 2026-08-03 — Per-page hit-rect cache invalidation piggybacks on scans already forced, not eagerly maintained everywhere (B-054)

**Decision**: `refRectCache.ts`'s `_defCache` (used by `hitTestDef` for
the "tap a symbol's own ink" gesture, REQ-109) is a lazy, build-once-
per-page cache with no freshness check of its own — nothing invalidates
it except an explicit `invalidatePage` call. Three actions that write
new `def`/`defm` ink (`defineAction`, `renameAction`, `recoverOrphanAction`)
now each call `invalidatePage` for the page they just wrote to. Separately,
a new `invalidateAllLoadedPages()` is called after the three call sites
that already force a full-note tag scan for other reasons (Redefine on
an existing symbol, Assign, Find Usages — all B-046/B-047's
`{forceFullScan: true}`), clearing every currently-cached page's
hit-rects note-wide.

**Alternatives rejected**:
- *Eagerly re-validate/re-warm the cache on every tap, regardless of
  whether anything changed*: defeats the purpose of caching at all —
  `ensurePageLoaded`'s whole design is to pay the `getElements`/tag-scan
  cost once per page, not on every motion event.
- *Track a "dirty" flag on ink moved by hand*: no signal exists for
  this — a hand-drawn lasso-drag happens entirely outside the plugin's
  view (no drag-completion hook), so there's no cheaper way to detect it
  than a scan that already happens to run for some other reason.

**Consequence**: a symbol's own ink moved by hand stays hidden from
`hitTestDef` at its new position (and wrongly still hits at its old
one) until the user happens to trigger Redefine/Assign/Find Usages once
— not instantly, but bounded to the next time any of those three
already-expensive operations runs, at zero added cost of its own (just
`Map`/`Set` deletes on data already being invalidated for other pages
that scan touched anyway).

---

## 2026-08-03 — B-052: two independent signals (existence × landed), not one combined timing-based gate

**Decision**: whether a tapped reference's "definition no longer
exists" message/orphan-mark fires is decided by two separate signals,
combined: **existence** (found / confirmed-missing / inconclusive — an
API-call failure vs. a genuinely empty result, from
`resolveSymbolElementsOnPageChecked`) and **landed** (whether
`navigateToDefinition`'s poll actually confirmed on-screen arrival).
Existence alone decides whether anything is reported at all;
`landed` alone decides the message's wording (whether it can honestly
claim "you've been taken to where it used to be").

**Alternatives rejected**:
- *Gate everything on poll timing alone* (the original proposal): a
  slow-but-genuine navigation could miss the poll's window and get
  wrongly bucketed as "inconclusive," suppressing a message that should
  have fired for a real deletion. Rejected once review surfaced this —
  poll timing is a proxy for "did we land," not for "does the
  definition still exist," and the existence check turned out to
  already be independent of navigation (a file-level `getElements` read
  keyed by page number, not by what's on-screen).
- *Collapse API failure and "genuinely not found" into one "not found"
  result* (the pre-fix behavior): this was the actual root cause — an
  API call failing when the host loses foreground focus (e.g. Settings
  intercepting the tap) looked identical to a confirmed deletion.

**Consequence**: `resolveSymbolElementsOnPage`'s existing callers are
unaffected — it's now a thin wrapper over the new checked variant,
identical behavior. Only the reference-tap path
(`showHighlightAndAwaitDismiss`) uses the richer signal; the symbol-tap
path (`showSymbolSpotlightAndAwaitDismiss`, REQ-109/110) collapses
`missing`/`inconclusive` back to a single "don't show" outcome, since it
has no orphan-marking side effect to protect either way. On-device
investigation of this fix also surfaced that the plugin's JS side
appears to freeze entirely (not just fail one API call) when the host
backgrounds shortly after a tap — logged as a durable finding in
`SDK_DOC.md` rather than chased further, since observable on-device
behavior (confirmed via two repros: no orphan mark, no message, note
unchanged) was a more reliable validation signal than logcat for this
specific class of timing-dependent interception.

---

## 2026-08-03 — CR-028: repair a moved definition at tap time via a narrow, single-symbol check, not a healTable call

**Decision**: when a tapped reference's definition isn't found at its
cached page, the tap handler now calls a new `resolveMovedDefinition`
(`symbolTable.ts`) that runs its own `scanTags` and, if the symbol's
definition is found elsewhere, repairs only that one reference's
stroke-link (reusing `repairMovedDefinitionLink`, CR-015) and patches
only that one symbol's `defPage` in the persisted table — instead of
calling `healTable` (which loops over and re-validates every symbol in
the table). A busy token is re-acquired for this window specifically
(released right after `navigateToDefinition`/before this point, per
CR-018's existing busy-release-before-highlight pattern), since this
path can now mutate the note (delete+insert a stroke-link) where the
pre-CR-028 fallback only ever inserted a warning marker.

**Alternatives rejected**:
- *Call `healTable` directly from the tap path*: rejected per explicit
  user direction — the concern was running a full per-symbol validation
  pass (disambiguation, orphan pruning, etc. for every *other* symbol
  too) on every tap that happens to miss its cached page, when only the
  one tapped symbol's location is actually in question. `scanTags`
  itself is still note-wide (unavoidable — there's no cheaper way to
  answer "does this definition exist elsewhere" without reading the
  note), but the resulting repair work is scoped to exactly one
  symbol/reference.
- *Trigger this check on every tap unconditionally*: rejected — it only
  runs after the existing single-page check already came back empty,
  which stays the common (cheap) case for a tap on a healthy reference.

**Consequence**: REQ-101/102 (CR-015) already established the general
self-heal contract but explicitly deferred correction to "the next scan,
whenever that runs" — CR-028 (REQ-130-134) adds the tap itself as a
trigger, and REQ-053 was narrowed so a reference is only marked orphaned
once confirmed missing from the whole note, not just its previously-known
page. REQ-031 was amended to carve out this specific fallback scan as an
exception to "going to a definition is fast, no indicator" — REQ-104's
existing per-page progress text applies to it via `scanTags`'s own
`updateBusyText` calls, no separate wiring needed.

---

## 2026-08-05 — CR-035/REQ-142: liveness checked at use-time, not proactively cleaned up

**Decision**: a dead symbol's leftover name ink, ≝ marker, or definition
content stops counting as "belonging to it" only at the moment it's
lassoed for `(Re)Define Symbol` or `Assign Definition` — determined by
resequencing each handler's existing table-healing call to run *before*
it branches on a raw tag match, instead of after. No new background
mutation was added; a dead tag is left dangling on disk until it's
actually reused.

**Alternatives rejected**:
- *Proactively strip a dead symbol's stale tags during the routine
  self-heal scan*: rejected — today's self-heal only repairs structural
  inconsistencies actually needed for correctness (duplicate defs, stale
  hit-rects); opportunistically rewriting tags nobody asked to touch yet
  is a bigger, less predictable blast radius for no benefit, since
  nothing surfaces/reports orphaned content today anyway.

**Consequence**: `(Re)Define Symbol`'s table fetch (`index.ts`) is now
unconditionally forced (`forceFullScan: true`) whenever the lasso
touches any def-ish tag, live or dead — previously it was only forced
once already known to be a genuine redefine. This adds one forced scan
to the specific edge case of lassoing already-dead-tagged ink (rare);
the common paths (untagged fresh define, genuine live redefine) pay
exactly the same cost as before, just resequenced earlier.
`defineAction` (REQ-140/141) has its own independent gate that only
accepts strokes tagged `unknown` and is unaware of liveness — callers
that decide a tag is dead must neutralize it (or drop a dangling dead
marker) before calling `defineAction`, rather than `defineAction` itself
special-casing liveness.

---

## 2026-08-05 — B-064: generalize the highlight-preemption guard to all four awaiting-input states, both directions

**Decision**: `pickerBridge.ts`'s `isAwaitingInput()` (already tracking
whether a picker, message, confirm dialog, or highlight is pending) is
now consulted from *both* directions of a potential clash, not just
one. `onMotionUp` (`index.ts`) bails early if anything is pending,
before its tap-driven reactions can show and clobber it. Symmetrically,
`highlightManager.ts`'s `dismissHighlightIfShowing` — previously only
ever resolving a pending *highlight* — was renamed `preemptPending` and
now calls `cancelPending()` (a strict superset, already resolving all
four pending states), so a deliberate new button press correctly
preempts a genuinely-open picker/message/confirm too, not just a
lingering highlight. The function's own `_hlGeneration` bump (its
separate guard against a superseded highlight's cleanup racing a newer
operation, same class as B-039) was kept unchanged underneath the
broadened call.

**Alternatives rejected**:
- *Fix only the tap-driven direction (`onMotionUp`)*: this was the
  originally diagnosed mechanism, but checking the reverse direction
  found `dismissHighlightIfShowing` had the identical gap for
  button-driven preemption — fixing one side and not the other would
  have left a symmetric bug in place.

**Consequence**: this closes the specific concurrent-clobber mechanism
B-064 was opened for (confirmed via logcat: no longer produces the
same clash). It does **not** close the broader symptom (ink getting
permanently stuck) — a *different*, harder mechanism was found
producing the identical end symptom via two view-transition cycles
landing close together in time even when strictly sequential, not
concurrent (split out to B-065, likely SDK-level timing, not a JS
state-guard gap).

---

## 2026-08-05 — CR-037: auto-lasso only as each operation's absolute last action

**Decision**: `useSymbolAction.ts` and `recoverOrphanAction.ts` each end
with a `lassoElements(rect)` call left open (no `setLassoBoxState(2)`)
so the newly inserted/recovered ink is pre-selected for the user — and
this call is placed strictly after every other write in that function,
with nothing mutating the note afterward.

**Alternatives rejected**:
- *Lasso right after inserting, then continue with later writes (relink,
  table update) while it's open*: rejected outright — `SDK_DOC.md`
  documents that leaving a lasso open without committing it
  (`setLassoBoxState(2)`) desyncs the host's element list from the
  note, silently no-opping further writes until the note app restarts.
  Confirmed with the user this risk is only acceptable when nothing
  writes afterward — placement had to be the true last action, not
  just "after the main insert."

**Consequence**: any future change to either function must preserve
this ordering — the auto-lasso call must stay the last thing that
touches the note, and no new write should be added after it without
first reconsidering this constraint.

---

## 2026-08-05 — CR-036: how far the symbol→term rename actually reaches

**Decision**: the rename touches four distinct layers, each renamed
independently after checking what was actually safe: (1) user-facing
strings (buttons/messages/SPEC.md) — always in scope; (2) the note's
own tag format (`SD_*` → `TD_*` prefixes in `constants.ts`) — in scope
*because the plugin was never released*, so no note in the wild carries
the old prefixes; (3) the SDK-level `pluginID`
(`com.supernote.plugin.symboldefinition` → `...termdefinition`) — in
scope for the same reason, confirmed this makes it a fresh install, not
an update, for anyone who'd installed the prior build; (4) the native
Android package (`com.symbol_definition` → `com.termdefinition`,
`build.gradle`'s `namespace`/`applicationId`, 4 Kotlin/Java source
files moved and their `package` declarations updated) — confirmed
separately from (3), since it's a materially different risk (a mistake
here breaks the Android build itself, not just a label).

**Deliberately NOT renamed**: the native `SDFileStorageModule`/
`SDFileStoragePackage` Java class names, and the native module's own
registered name (`"SDFileStorage"`, read via `NativeModules.SDFileStorage`
in `src/utils/fileStorage.ts`). This is a live JS↔Native bridge contract
— renaming it means changing both sides in lockstep with no compiler
safety net catching a mismatch (a wrong string on either side fails
silently at runtime, breaking all symbol-table read/write). Narrower
and riskier than the four layers above for no user-visible benefit,
since this name is never shown to anyone. `MainActivity.kt`'s
`getMainComponentName()` string was updated to `"term_definition"` for
consistency, but this already didn't match `app.json`'s `name` before
this change either (`"SymbolDefinition"` vs `"symbol_definition"`) —
apparently dead/unused for how Supernote's plugin host actually loads
the JS bundle, so not treated as load-bearing.

**Alternatives rejected**:
- *Rename everything including the native module bridge name*: rejected
  per above — real breakage risk, zero user-facing benefit.
- *Leave the tag prefix/pluginID/Android package alone, UI-only rename*:
  this was the original, more conservative scope — escalated after the
  user pointed out the plugin was never released, so the usual
  migration/compatibility concerns motivating that caution don't apply
  yet, and later (post-release) this door closes.

**Consequence**: any future rename attempted *after* release would need
a real migration story for layers (2) and (3) that this pass didn't
have to build. `SDFileStorage`/`SDFileStorageModule`/`SDFileStoragePackage`
remain permanently named after the old identity unless a future change
specifically takes on the JS↔Native lockstep-rename risk.

---

## 2026-08-05 — B-067: CR-037's auto-lasso reverted, not just re-scoped

**Decision**: CR-037 (the auto-lasso decision immediately above) is
fully reverted, in both files, rather than kept with tighter
conditions. Confirmed via live A/B testing (toggle the auto-lasso off,
then on, then off again, rebuilding each time) that leaving a lasso
open — even as an operation's genuine last action, the condition
CR-037's own decision required — breaks native's own subsequent
tap-navigation on the element left inside it. The "further writes
unaffected" testing done for CR-037 only checked *plugin-driven*
writes; it never checked native's own tap handling, which turned out
to be the actual risk.

**Alternatives rejected**:
- *Keep the auto-lasso but explicitly commit it (`setLassoBoxState(2)`)
  right after showing it*: this would likely avoid the desync, but
  also defeats CR-037's entire purpose — a lasso that closes itself
  immediately isn't "pre-selected for the user," it's just a flash.
  Not worth the complexity for a feature that can no longer do what it
  was for.
- *Keep it only in `recoverOrphanAction.ts`, since that path wasn't
  independently confirmed broken*: rejected as too risky given
  `SDK_DOC.md`'s desync warning reads as host-wide bookkeeping, not
  scoped to the specific lassoed elements — `recoverOrphanAction`'s
  auto-lasso sits on the same page as the reference it just relinked.
  Reverted precautionarily; confirmed working after the revert, but
  never independently confirmed *broken* before it, so this one's
  actual risk level remains slightly less certain than
  `useSymbolAction`'s.

**Consequence**: `SDK_DOC.md` corrected — the "confirmed safe as last
action" claim added for CR-037 was wrong and has been replaced with
this finding. No known way currently exists to get CR-037's convenience
without this risk; re-attempting it would need an actual fix for the
underlying host-desync, not just a different call-site policy.

---

## 2026-08-06 — CR-041: widen a stroke Link's rendered width via an extra covered stroke

**Decision**: `useSymbolAction.ts` inserts one extra, near-invisible dot
stroke — tagged the same as the reference (`TD_REF`) — positioned just
past the reference ink's own corner, before building the reference's
Link. Since `SDK_DOC.md` already established that a stroke Link
(`category=1`) ignores any rect/width passed directly and recomputes
its own bounding box from `controlTrailNums`'s covered strokes, making
the covered strokes' own bounding box bigger is the only lever
available — done by adding a stroke whose position, not visibility,
does the work.

**Two non-obvious findings, confirmed on-device, added to
`SDK_DOC.md`**:
- A pure-white (`0xFF`) stroke is **silently dropped** from an
  `insertElements` batch — the call still reports `success: true` for
  the whole batch, but the white element specifically is simply absent
  on the next read. No error, no partial-failure signal. `0xFE`
  (lightest non-white) used instead — confirmed to both survive and be
  imperceptible in practice.
- EMR's X/Y axes are **swapped** relative to screen X/Y, not just
  scaled — already documented in `SDK_DOC.md`'s conversion formulas,
  but easy to get backwards in practice: two consecutive attempts at
  "extend rightward" moved the point in the wrong direction (further
  down, not right) before the swap was applied correctly. Final
  position was then dialed in visually, on-device, over several
  iterations — not purely derived from the formulas alone.

**Alternatives rejected**:
- *CR-040 (bump `Link.width` directly)*: already known dead on arrival
  — the SDK ignores it outright for `category=1`, per `SDK_DOC.md`.
- *A separate, purely-visual underline element (like `buildDefLineEl`)*:
  considered while scoping CR-040's rejection, not pursued once this
  approach was confirmed simpler — no new element type, no new
  redefine-time rebuild logic (the padding dot travels for free
  wherever "this reference's own ink" is resolved by tag).

**Consequence**: only wired into `useSymbolAction.ts` (fresh reference
insertion) — deliberately **not** wired into `renameAction.ts`'s
reference-rebuild path (redefining a symbol copies fresh ink from the
*new* definition onto every reference, which never included this dot,
so a redefined reference reverts to the pre-CR-041 width). Recovery and
disambiguation should carry the dot along for free, since both resolve
"this reference's own ink" by tag rather than rebuilding it from
scratch — not independently verified on-device, only reasoned from
reading their code. If reference underlines are ever seen looking
inconsistent (some wide, some tight) after a redefine, this is why.

---

## 2026-08-06 — CR-026 (self-heal relocated definition content) not pursued: no fix restores the spotlight

**Decision**: dropped CR-026 (self-heal a term's definition content
when its ink is hand-relocated to a different page) without
implementing anything, after escalating to Feature and drafting
REQ-150/151 — the requirements themselves were withdrawn once a
structural gap surfaced at requirements approval.

**Why no fix is possible, not just "not attempted yet"**: the spotlight
shown after navigating to a term (REQ-108/109) looks up both the
term's own ink and its assigned content on the *same* page —
`highlightManager.ts`'s `computeSpotlightRects` calls
`computeRectForKinds` twice with the identical `page` argument, once
per kind. There is no independent "go look at the content's own page"
navigation. Unlike a moved *term* (REQ-101 — fixable, because
navigation just retargets to wherever the single term now is), content
physically relocated to a different page than the term's own ink can
never be shown alongside it again, no matter how accurately a stored
location hint tracks where it went — there's nothing for that hint to
be consulted *for*, since the plugin only ever displays one page at a
time.

**Alternatives considered**:
- *Store a `contentPage` hint and repair it opportunistically*
  (mirroring `defPage`'s own healing, CR-015/B-013): the originally
  planned approach — abandoned once the above made clear the hint
  would have no consumer that could act on it.
- *Detect relocation and tell the user* ("this term's content isn't
  next to it anymore"): would be observable and honest, but adds a new
  message/behavior branch for a self-inflicted hand-edit outside the
  plugin's own operations, decided not worth it.
- *Detect relocation and auto-clean the stray tag*: same rejection —
  extra mechanism for a case the plugin can't meaningfully act on
  either way.

**Consequence**: current behavior (relocated content silently behaves
exactly like unassigned content, REQ-110) stands as the only honest
outcome — nothing changed. `CRS/CR-026.md` closed as "Not pursued."

---

## 2026-08-06 — "Repair Terms" (CR-038): a forced full scan must also invalidate the tap-hit cache; its result message can't distinguish outcomes it can't measure

**Decision**: `handleRepairButton` calls
`ensureHealthy(filePath, {forceFullScan: true})` *and*
`invalidateAllLoadedPages()` unconditionally, and always shows the same
neutral confirmation message regardless of whether anything changed.

**Two findings, both caught only by on-device validation, not code
review (B-068, B-069)**:
- Every prior forced-full-scan call site (Redefine, Assign Definition,
  Find Usages) already paired the scan with
  `invalidateAllLoadedPages()`, per the B-054 decision (2026-08-03)
  that documented exactly this requirement — CR-038's first
  implementation simply missed copying that second call. A forced full
  scan that corrects the `SymbolTable` but leaves `refRectCache.ts`'s
  screen-rect cache stale reproduces B-054's known symptom (old tap
  location wrongly reacts, new location doesn't) with no warning,
  because nothing type-checks "you forgot the paired call."
- `ensureHealthy`'s `changed` flag only reflects whether the
  `SymbolTable`'s own stored fields needed correcting — it says nothing
  about whether the (always-run, never-diffed) cache clear actually
  mattered. A term whose *content* moved within the same page never
  touches `defPage` (no stored hint exists for content at all, per the
  CR-026 entry above), so `changed` stayed false in exactly the case
  where the cache clear was the only thing that fixed anything. A
  result message driven by `changed` alone therefore lied in that case
  ("nothing needed repairing" right after fixing something).

**Alternatives rejected**:
- *Keep a two-branch message, but base it on something else knowable*:
  nothing else was available — `invalidateAllLoadedPages()` clears
  without diffing (by design, see B-054: diffing before clearing would
  mean doing the expensive per-tap work the cache exists to avoid).
- *Amend `ensureHealthy` to also report whether the cache was stale*:
  would require comparing old vs. new rects before discarding the old
  ones — same cost objection as above, for a button whose only purpose
  is the recheck itself.

**Consequence**: `REQ-161` amended from "tells the user whether
anything actually needed fixing" to "confirms the recheck has
completed" — the stronger claim was never something this operation
could honestly make. Any future button that forces a full scan should
copy both calls (`ensureHealthy({forceFullScan: true})` +
`invalidateAllLoadedPages()`) as a pair, and should default to a
neutral completion message unless it has an actual diff to report.

## 2026-08-07 — B-072: give the reference padding dot its own tag kind (`TD_REFPAD`), distinct from `TD_REF`

**Decision**: CR-041's padding dot was tagged identically to the
reference it belongs to (`TD_REF:<id>:<refId>`) specifically so it
"travels" automatically wherever "this reference's own ink" is
resolved by tag. That assumption held for redefine/disambiguation, but
broke for orphan recovery: recovery reads "the reference's own ink" by
the same tag and reuses it as the *term's own new identity* — so the
dot got baked permanently into the term, and every later reference
carried the old dot plus a fresh one of its own, compounding on each
further recovery (user found 2 dots where there should be 1, and
correctly diagnosed the mechanism before it was confirmed in code).
Fixed by splitting the tag: `TD_REFPAD` for the dot, `TD_REF` for real
reference ink. Recovery's existing `'ref'`-only filter (`index.ts`)
then excludes the dot with no change needed there; everywhere else
that must still treat the dot as part of "this reference's own ink"
(`resolve.ts`'s `resolveRefInstanceOnPage`, `renameAction.ts`'s
old/new-strokes lookups, `symbolTable.ts`'s `disambiguateDuplicateRef`)
was broadened to accept either tag kind.

**Alternative rejected**: also detect and strip already-corrupted
terms (ones that already have an extra dot baked into their own ink
from a past recovery). Explicitly out of scope per user direction —
this fix only stops new corruption; existing corrupted terms are left
as-is.

## 2026-08-07 — B-073: fixed (not width-scaled) padding-dot offset, dialed in on-device to 900 EMR (~106px)

**Decision**: `buildRefPaddingDotEl`'s `padOffset` — how far the
padding dot sits from the term's own ink, which is what actually
widens the reference underline — is a fixed constant, not scaled by
the term's own on-screen width. Scaling shrank the offset toward zero
for narrow terms, making the widening imperceptible for them (B-073).

**Alternative rejected**: keep some form of proportional scaling
(e.g. relative to term width, or a minimum-plus-proportional hybrid).
Rejected on the same grounds as the original bug — anything tied to
the term's own size reintroduces the same failure mode at some size
extreme, just moved. A fixed offset is simpler and was already the
project's real intent (CR-041 wanted a small, roughly constant
underline pad, not a proportional one).

**Tuning, on-device (no formula derived it — same as CR-041 itself)**:
400 (the old formula's zero-bbox fallback, never itself visually
validated) → ~47px, too tight. 2000 → ~236px on a 74px-wide term, way
too much. Split the difference at 900 (~106px) — confirmed good on
both a narrow and a normal-width term. `pxToEmrY` (screen-px → EMR-Y)
was ~8.456 on the test device/page; not assumed stable across
devices/pages, so this constant may need revisiting if it's ever
reported off on a different device.

---

## 2026-09-01 — CR-046 permission check memoized as a shared promise, not a startup lifecycle hook

**Decision**: `permissions.ts`'s `ensureNotePermission()` memoizes the
check/request work itself as a module-level `Promise<string | null>`.
The first caller (whichever operation happens first — a write handler
or `onMotionUp`'s tap path) triggers the real `hasPermission`/
`requestPermission` round trip; every other caller, concurrent or
years later in wall-clock terms, just awaits that same resolved
promise.

**Alternatives rejected**:
- *`PluginManager.init()` + `registerPluginLifeListener` startup hook*
  (DIAGNOSTIC.md's original proposal): rejected before implementation —
  an API this codebase has never used, with undocumented timing
  relative to the first tap (would a very fast first tap race plugin
  init and see the permission as ungranted?). The promise-memoization
  approach gets the same "request once, cache the result" outcome with
  zero new API surface and no ordering assumption to get right.

**Consequence**: a denial is cached too, not retried per call —
consistent with REQ-180's "cleanly aborted" contract. A user who
changes their mind via device settings mid-session needs to relaunch
the plugin to get re-prompted; accepted staleness tradeoff, since
`getElements` is called dozens of times per minute in normal use and a
live check on every call isn't viable.

**Unrelated to this decision — found during the same validation pass**:
on Chauvet 2.26.40 Beta, once `FILE:READ` was correctly declared and
granted, `getElements` started succeeding but returns every element
with `userData` stripped, even reading back an element written moments
earlier in the same operation — a separate, Ratta-side platform bug
(B-076), not fixable from plugin code. See `BUGS/B-076.md`, `SDK_DOC.md`,
`FEEDBACK.md`. CR-046/REQ-170/180 (the permission work itself) are
implemented and validated independent of that; the CR is paused, not
because of anything wrong with the permission handling, but because
`userData` is this plugin's only way to identify its own elements, so
Insert Reference can't be fully validated cross-page until Ratta ships
a fix.

## 2026-11-28 — CR-046 permissions checked live on every operation; refusal cancels silently (supersedes 2026-09-01 memoization)

**Decision**: `permissions.ts` caches nothing. Button actions call
`ensureNotePermission()` (check each permission, request any missing,
cancel the operation silently if any isn't granted); the tap path calls
`hasReadPermission()` (READ only, never prompts — a tap navigates, never
edits). No message on refusal (REQ-180 amended accordingly).

**Alternatives rejected**:
- *Memoized grant/denial (the 2026-09-01 decision)*: a permission removed
  in device settings left a stale grant, so the next read came back empty
  and surfaced as an unrelated "Term not found"; a stale denial blocked a
  later grant until restart. The premise that a live check per call isn't
  viable was wrong — `hasPermission` measured at ~2 ms on-device.
- *Re-verify permissions before every result message and swap in a "no
  longer granted" message*: worked, but only told the user after the
  operation had already failed — REQ-170 wants the prompt before.
- *"Permission declined" / "isn't granted" message after the dialog*:
  after a revoke, the host's dialog routes to Settings and resolves `0`
  the moment it closes, before the user acts there — indistinguishable
  from Cancel, so no message could be truthful. User's call: cancel
  silently either way; retrying is the user's job.

**Constraint**: the host gives no signal for "user went to Settings and
granted it" — only a live `hasPermission` on the next operation sees it.

## 2026-12-04 — CR-001 result lists: page renders cropped in the plugin view, session cache

**Decision**: Find Orphans/Find Usages show a pop-up list. Each entry is
a fixed-width window (1200 page px, reference-centred) of a
`generateNotePng` rendering of its page, drawn at 60% via an
`overflow: hidden` view. Navigation is `jumpToPage`. Results are cached
in memory per note (orphans; usages per term) until restart; the
plugin's own Recover Orphan drops that group, Insert Reference and
Redefine drop that term's usages (next request rescans).

**Alternatives rejected**:
- *Keep writing report pages*: the user wanted navigation without
  leaving behind generated pages; blocked before only by the missing
  go-to-page API, which `jumpToPage` now provides.
- *Draw the reference's strokes in RN* (for orphan previews):
  `react-native-svg` adds a native dependency; plain-view line drawing
  looks poor on e-ink. Page renders give real ink and context for free.
- *Add a new reference to the cached usages list on insert*: needs a page
  render during every Insert Reference; dropping that term's cache costs
  one rescan only when the user actually reopens it.
- *Persist the cache*: could be days stale; session-only plus "updated X
  ago" and Refresh keeps it honest.

**Constraint**: `generateLassoPreview` only captures the current page, so
nothing else could produce images of other pages.

## 2026-12-07 — CR-048 software-in-the-loop tests against a fake SDK

**Decision**: `npm test` runs the plugin's own code in Jest against
`test/fakes/snPluginLib.ts`, a world model of the tablet: the note as data
is modelled (pages, elements, numInPage, userData, stroke scale, links);
host interactions are scripted (permission answers, lasso, view, page
rendering); timing, native view lifecycle and rendering are not modelled.
Test states are built by driving the plugin's own actions (define, insert
reference), not by hand-crafting elements.

**Alternatives rejected**:
- *Per-test hand-written mocks*: each test would encode its own guess of
  the SDK; one shared model keeps assumptions in one place, each citing
  its source.
- *Automating the tablet (adb input)*: `adb shell` is unavailable on this
  firmware, and it would still be slow and flaky.

**Constraint**: the model encodes our understanding of the SDK; anything
host-dependent stays a manual test (roles.md, Architect).

## 2026-12-07 — Verification argument: result lists

Both lists reach the user only via `showResultList` → `openResults`, and
are rendered only by `ResultsView` (structure checks:
`test/structure/shared-paths.test.ts`). So the view's behaviour shown
manually on the orphans path (TC-025, TC-027) holds for usages too; what
differs per list — which entries are gathered, empty texts, saved-list
upkeep after the plugin's own actions — is decided in JS and tested
automatically (`test/actions/result-lists.test.ts`,
`results-view.test.tsx`). Exception: Find Usages starts from an active
lasso, a different native state when the view closes and jumps — its
open/tap stays manual (TC-028).

## 2026-12-07 — Verification argument: duplicate-copies refusal

Redefine, Assign Definition and Find Usages refuse a term with two
physical copies through one helper, `duplicateCopiesRefusal`, the only
place the message is worded (structure check). All three are lasso
actions shown by the same handler and message path, so the message seen
manually on the assign path (TC-017) holds for the others; each path's
refusal is tested through the real handler
(`test/actions/duplicate-refusal.test.ts`).

## 2026-12-07 — Verification argument: permission gate

Every entry point wired in `index.js` calls the permission check before
any note access; buttons request missing permissions, the tap path only
checks. Tested per entry point, including that nothing is read or written
and no message is shown when not granted, and that no entry point is
missing from the test (`test/structure/permission-gate.test.ts`). The
dialog itself is host behaviour — manual on one path (TC-039, TC-040).

## 2026-12-07 — Verification argument: screen positions from the page scale

`emrBboxToScreenRect` derives the page scale from the page size itself;
callers can no longer pass a stroke's own scale (B-077's cause) — enforced
by its signature. The conversion is unit-tested for native and
foreign-scale strokes against on-device data
(`test/unit/coordinates.test.ts`); placement on the tablet is seen
manually where markers and highlights appear (TC-020, TC-004).

## 2026-12-08 — B-078 re-assert the pen block after each pop-up is laid out

**Decision**: each interactive pop-up (picker, result lists, message,
confirm, spotlight) has its own root `key` and calls `reassertPenBlock`
from `onLayout`: `showPluginView()` now and +300 ms, skipped once that
pop-up is gone (counter bumped on every mode change).

**Alternatives rejected**:
- *Register buttons with `showType: 2` (fullscreen)*: tried on-device —
  only shifted the race (the host's own early show made ours usually land
  last); 1 of 5 still leaked.
- *Re-send once right after setting the pop-up state*: lands before the
  host's content detection, which then lifts the block again.
- *Clean up the stray dot afterwards (B-026's old approach)*: needs a
  note write per tap and can't tell the dot from intended ink.

**Constraint**: the host lifts the pen block when it detects plugin
content (undocumented; asked Ratta via FEEDBACK.md) — the last
`showPluginView` before the user taps must come after that detection.

## 2026-12-08 — B-079 link rebuilds stay delete-first

**Decision**: Recover Orphan's relink deletes the old links and ⚠ markers,
flushes (`saveCurrentNote`), re-reads and retries the delete once if a
link survived, then inserts the new links — the same delete-first order
as the other three link rebuilds.

**Alternatives rejected**:
- *Insert the new link first (CR-045's proposal)*: impossible — the SDK
  refuses a link over strokes another link covers (error 513).
- *Delete then insert without the flush/re-read*: a delete can report
  success without landing; the insert is then refused all the same.

**Constraint**: one link per stroke (SDK_DOC.md §4). The bounded gap — a
reference unlinked until Repair Terms if interrupted — is accepted.

## 2026-12-08 — B-060 jump ourselves when a reference's link doesn't

**Decision**: a reference tap still relies on the native stroke link; when
the page hasn't changed after the short poll, `navigateToDefinition`
closes the view, calls `jumpToPage(defPage)`, polls again and reopens the
view for the spotlight.

**Alternatives rejected**:
- *Find and fix the root cause first*: host behaviour, not reproducible
  on demand; the host lists the link and the tap is inside it, yet no
  jump. Weeks of B-060 history without a confirmed cause.
- *Insert links via `insertPageElements` instead*: A/B on-device showed
  no difference.
- *Drop native links, navigate only ourselves* (deferred, not rejected):
  removes a class of link bugs and simplifies the spotlight, but makes
  our hit-test the only path (it misses on references moved by hand,
  where the native link still works), loses navigation without the
  plugin (other devices, export), and needs an underline and duplicate
  tracking of our own. Worth a CR after the release.

**Constraint**: `jumpToPage` needs the plugin view closed (SDK_DOC.md §6).

## 2026-12-08 — CR-054 one "Term Operations" lasso button

**Decision**: a single lasso button; `termOperations.classify` decides
from the selection which operations apply (REQ-400–450). One → run it;
several → a choice pop-up. The operations themselves are today's code,
moved into `runDefine`/`runRedefine`/`runAssign`/`runUsages`/
`runRecover`. Choosing uses the quick `ensureHealthy` (liveness only);
redefine/assign still force the full scan before writing (B-046), so Find
Usages stays fast (REQ-240).

**Alternatives rejected**:
- *Keep three buttons*: the user had to know which one fit a selection;
  two of them took the same kind of selection.
- *Pre-select by where the new ink is*: too vague for little value (user).
- *Full scan before choosing*: makes every Find Usages pay for a scan.

## 2026-12-08 — Verification argument: Term Operations

Every lasso action goes through one button, and the choice pop-up lists
only `classify`'s output — enforced by `test/structure/term-operations
.test.ts` (one type-2 registration; `openChoice(c.ops)` the only call).
So: which operations each selection offers is covered by automated tests
(`test/unit/term-operations.test.ts`), single-vs-choice, close-writes-
nothing and detach-without-asking by `test/actions/term-operations
.test.ts`; the pop-up itself (render, pen tap, choose/close) is manual
once (TC-049), as is the button in the toolbar (TC-047).

## 2026-12-08 — CR-055 one "Terms" toolbar button: the picker, with two extra actions

**Decision**: the toolbar button opens the term picker directly; Find
orphans and Repair terms are buttons inside it. `handleTermsButton`
releases busy (view kept open) and then calls the existing orphan/repair
handlers unchanged.

**Alternatives rejected**:
- *A plain action menu (like Term Operations)*: adds a tap to inserting a
  reference — by far the most frequent action — to tidy away two rare ones.
- *Run orphans/repair inside the Terms handler's busy token*: they'd hit
  their own "Busy — please wait." guard; duplicating their bodies instead
  would fork two handlers.

## 2026-12-09 — CR-058 one shared reference-link writer

**Decision**: `refLinks.linkReferences` is the only code that writes
reference links. Every path writes its own strokes, then calls it: save
(before writing) → read until the strokes are visible → delete stale links
(overlapping or tagged), save (B-079: an insert right after a delete lands
nothing otherwise), re-read, retry the delete → insert **one link per
call**, check → save (otherwise links on a page other than the one shown
stay invisible until the note is reopened — removed once in the cleanup,
regression seen on-device, restored) → read back and verify each reference has exactly one link,
on its strokes, to its term's page; one more round for failures. Repair
terms rebuilds references lying off the page, then relinks every unlinked
reference. Redefine places references on
their old *ink* (not the padding dot — that made them creep, B-085) and
keeps them on the page.

**Alternatives rejected**:
- *Patch each path as it breaks* (B-074, B-079, B-084, B-085): the same
  bug kept coming back through the next path.
- *Trust the insert's reported result*: refusals went unnoticed for months.
- *Delete off-page leftovers*: can't tell them from real references;
  rebuilding them loses nothing.
- Dropped during the 2026-12-09 cleanup (hypotheses disproved on-device):
  "unsaved delete → 502" in the fake;
  rebuilding references still refused after a retry ("damaged strokes" —
  the rebuilt copy was refused too, it was off the page); re-reading the
  term's strokes on insert; `resolveRefInstanceOnPage`'s `waitForStrokes`.

**Constraint**: tablet quirks — 513 one link per stroke; empty reads right
after writes on the current page; deletes/writes reporting success without
landing; a batch of links fails whole on one bad link (502); links over
off-page strokes are refused. Two saves follow writes, each with
on-device evidence (after deleting stale links: B-079; after inserting
links: links on other pages invisible otherwise) — SDK_DOC.md §2's "never
save right after a write" is narrowed accordingly.

## 2026-12-09 — Verification argument: one link writer

Every link-writing path (insert, redefine, recover, disambiguation, moved
term, Repair terms) goes through `linkReferences` — enforced by
`test/structure/ref-links.test.ts`. Its quirk handling is tested on every
path, with each injected quirk (`test/actions/ref-links.test.ts`, grid +
drift / off-page / damaged-reference cases). Link writing is host-dependent,
so each path keeps its own manual case on the tablet (TC-003, TC-008/009,
TC-022, TC-023, TC-030/031, TC-055).

## 2026-12-09 — CR-059 waiting for a page: link tap vs. programmatic jump

**Decision**: after a tapped link the plugin checks 5 times (B-070: it
lands at once or never); after its own `jumpToPage` it checks up to 300
times (~2 s) — the jump takes longer to land (s1r27 gave up at 40 ms).
Both loops have no timer: JS timers don't fire while the tablet is idle
(SDK_DOC.md §6; a timed pause stalled the loop in s1r28) — structure
check in `test/structure/ref-links.test.ts`. Spotlight rects go through
one pixel→overlay conversion (`toOverlayRect`), shared by term and list.

**Alternatives rejected**: one poll length for both (too slow to give up
on dead links, or too short for jumps); a timed pause between checks.

## 2026-12-09 — CR-060 Repair terms restores a missing preview

**Decision**: Repair terms checks each term's preview by asking React
Native to load it (`Image.getSize`; the SDK has no file-exists call). If
it loads under the standard name, only the stored path is restored
(silent). If not, the preview is captured again from the term's own ink
on its page — jump there (view closed), lasso, capture, release — then
back to the starting page.

**Alternatives rejected**: re-capture every term's preview on every
Repair (testable by hand on any note, but visits every term's page each
time); restore the path only, never re-capture (leaves a lost file
unrepaired). No landscape guard: Rename/Recover capture the same way
without one.

**Constraint**: `lassoElements` only works on the shown page; jumps need
the view closed first (SDK_DOC.md §5–6).

## 2026-12-09 — Verification argument: Repair terms previews

Path-restore is tested on-device (TC-060). Re-capture can't be set up by
hand (the image folder isn't reachable without root), so it rests on:
the capture itself is the shared `captureLassoPreview` that Redefine uses
(TC-008 checks the resulting preview); the jump is the shared
`jumpToPageAndWait` that a result-list pick uses (TC-058); the decision logic
(which terms, which page, back to start, lasso released) is covered by
`test/actions/repair-previews.test.ts`; the structure check in
`test/structure/shared-paths.test.ts` fails if Repair stops going through
`repairPreviews` → `captureLassoPreview`.


## 2026-12-10 — B-090 Term previews: lasso with a margin, capture only an exact selection

**Decision**: A term's preview is captured by the plugin's own lasso
around the term's strokes plus `PREVIEW_LASSO_PAD` (150 EMR ≈ 18 px),
and only if `getLassoElements` is exactly those strokes; otherwise no
preview (the list shows the term as text). One shared
`captureTermPreview` (logic/termPreview.ts) reads the term's strokes on
its page and captures — used by a same-page redefine (after the rewrite,
when its ≝ is already placed clear of the new ink), recover and Repair
terms. Redefine from another page captures the raw new ink there.

**Alternatives rejected**: no margin (border strokes dropped, B-090
runs 4/7); margin 300 ≈ 35 px (would reach the underline at 30 px and
the ≝ at ~31 px); capture without a check (captured the user's lasso
with the ≝, or only the ≝); delete the ≝ before capturing (fixes only
the ≝ case, reverses insert-before-delete); retry or Repair after a
refused capture (on-device: the host's wider box for the stroke persists
through save + reload — B-090 retry test).

**Constraint**: the host selects strokes fully inside incl. ink width,
text boxes it merely touches, and some just-written strokes carry a host
box ~35 px wider than their ink (FEEDBACK.md). Accepted residual: new
ink written into the ≝ may give the text label.

**Pruned**: capture at the end of a same-page redefine had no on-device
run proving a benefit (its target case hits the wider-box quirk); kept
for the single shared path and because the ≝ is clear by construction.
All [B-090] probes and the retry experiment removed.

**Verification argument** (updates CR-060's): TC-008 checks a redefine's
preview by hand — the capture is the shared `captureTermPreview`; TC-009
checks it after an extend; recover/Repair/cross-page logic is covered by
`test/actions/preview-capture.test.ts` against the fake's lasso model
(each rule from a logged run); the structure check in
`test/structure/shared-paths.test.ts` fails if redefine, recover or
Repair stop going through `captureTermPreview`.

## 2026-12-10 — B-091 Finger taps on host UI: wait for our button press, plus canHandwrite

**Decision**: `onMotionUp` waits up to `TAP_BUTTON_WINDOW_MS` (250) after
the lift, looping on `getCurrentPageNum()` (no timer), and drops the tap
if Terms / Term Operations was pressed meanwhile (`noteButtonPress()`,
first line of both handlers). Kept alongside: `canHandwrite()` asked at
finger-down — false drops the tap.

**Alternatives rejected**: `canHandwrite()` alone (on-device it read
false for only 1 of 5 taps on a plugin-list button — host-dependent,
undocumented); asking it at the lift (by then the menu may be closed);
polling it over time (JS timers idle with our view closed — no data);
a `setTimeout` wait (fires late, at the next touch — SDK_DOC); host
disable-area rects (logged by the host, not exposed by the SDK —
FEEDBACK.md).

**Constraint**: the motion listener gets every touch with no "on page"
flag; the button press reaches us 45–140 ms after the lift (5 runs).
Accepted residual: another plugin's button, or a sidebar-strip icon,
over a reference can still react (we get no press; `canHandwrite`
catches some). Taps now react ≤250 ms later — not noticeable on-device.

**Pruned**: nothing beyond the `[B-091]` diagnostics — `canHandwrite`
at finger-down kept for evidence it caught the tablet's own menu
(07:59:32, 08:43:41) and never fired on a page tap.

**Verification argument**: TC-061 checks both buttons by hand (the
press timing is host-dependent); `test/actions/tap-cache.test.ts`
covers the drop/no-drop logic and holds a structure check that both
button handlers call `noteButtonPress()` first.

## 2026-12-11 — B-092 The B-091 button-press wait runs after the hit-tests

**Decision**: `onMotionUp` reads the page, runs the B-044/B-027 guards,
loads tap areas and hit-tests straight after the lift; only a tap that
hit something then waits for a button press (`buttonPressedAfter`).

**Alternatives rejected**: waiting first (B-091 as shipped — the host
follows a tapped link ~240 ms after the lift, so the page read saw the
destination page and the B-044 guard dropped every such tap); a shorter
window (the press arrives up to ~150 ms after the lift, the jump ~240 ms
— too tight a margin to rely on); relaxing the B-044 guard (it's what
tells a swipe from a tap).

**Constraint**: B-092 logcat — lift 04.566, `jumpToLinkPage` 04.808.
Taps on nothing no longer wait at all.

**Verification argument**: TC-020 (and the live-reference spotlight)
checked by hand on s1r35, with TC-061's button check re-run;
`test/actions/tap-cache.test.ts` models the host jump at 240 ms
(`world.hostJump`) and checks the reaction still happens, the press
still drops a hit, and a miss doesn't wait.

## 2026-12-11 — B-093 One orphan-marking path; "already marked" by tag, not position

**Decision**: every ⚠ goes through `markOrphansOnPage`
(`orphanWarning.ts`): one ink resolver (`refInstancesOnPage` — a link's
`controlTrailNums`, `ref`-kind only, padding dot excluded); "already
marked" = a `warn` element tagged with the same `symbolId:refId`. Before
marking, same-page copies of a selected orphan that share its id are
split: the oldest copy (lowest link `numInPage`) keeps the id and its ⚠,
each newer copy gets a fresh id (strokes via the shared
`retagRefStrokes`, link tag relabelled in place in a separate call — an
orphan has no term page to relink to). Only orphans' copies are split;
a live term's copies stay `healTable`'s job, since it also records the
new id. Supersedes B-042's position-based check (`WARN_PROXIMITY_PX`).

**Alternatives rejected**: keep the 20 px proximity check (B-093: three
paths resolved the ink three ways; the known-orphan tap included the
padding dot, ~106 px off, so the second ⚠ missed the window); re-ID the
copy being marked (tapping an already-marked original after a paste would
re-ID it and mark it twice); split copies note-wide (a ⚠ belongs to one
page — same page is enough, at no extra read).

**Cost**: no extra page read; one write pair per pasted copy, only when
copies share an id.

**Accepted gap**: a ⚠ pasted along with its reference keeps the old id —
the copy gets its own ⚠ and the pasted one is left behind.

**Verification argument**: TC-020 and a hand-run pasted-copy check on
s1r36 (host-dependent: tap → marker on screen);
`test/actions/orphan-marking.test.ts` covers the logic (both tap entries
leave one ⚠ and place it where Find orphans does; pasted copies get one
each; the marked original isn't re-marked); a structure check in
`test/structure/shared-paths.test.ts` fails if a marking path stops going
through `markOrphansOnPage` or position-based dedupe comes back.

## 2026-12-14 — B-094 A reference's tap area is exactly what its link covers

**Decision**: the plugin's tap area for a reference is the bounding box of
the strokes its link covers — `ref` ink **and** its `refpad` padding dot
(CR-041), the same strokes `refLinks.strokesOf` links — built in one place,
`refRectCache.ensurePageLoaded`. A padding dot with no ink beside it is not
a reference. The warm copies written after insert (`useSymbolAction`) and
redefine (`renameAction`) are dropped: both now invalidate the page, and
the next tap reads it fresh.

**Alternatives rejected**: widen the two warm paths to include the padding
too (three builders drifting apart is how the ink-only area survived in the
first place).

**Cost**: one page read on the first tap after an insert or redefine.

**Verification argument**: on-device s1r37 — tap past the ink end, tap
straight after inserting, and redefine-then-tap on another page all hit
(2026-12-11 / 2026-12-14); `test/unit/ref-rect-cache.test.ts` checks the
tap area matches the link's own `controlTrailNums` strokes, read fresh and
straight after an insert.
