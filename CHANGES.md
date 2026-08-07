# Changes

## Unreleased

### Improvements
- The plugin is renamed from "Symbol Definition" to "Term Definition" —
  "symbol" is replaced by "term" everywhere (button names, messages,
  the plugin's own name in Settings), since the underlying idea works
  just as well for a word or phrase defined in plain prose as for a
  maths/code symbol. What used to be called a symbol's "definition
  content" is now just called its "definition" — the term itself is
  what used to be called the "definition." Behavior is unchanged, only
  the wording. Because the plugin's own identity changed, this needs a
  **fresh install**, not an update — uninstall the old "Symbol
  Definition" plugin first if you have it, then install this one.
- Renamed buttons: "Use Symbol" → "Refer to Symbol" → "New Term
  Reference" → "Insert Reference", "Generate Orphan Report" →
  "Find Orphans", "Define/Rename Symbol" → "(Re)Define Symbol" →
  "(Re)Define Term", "Assign Definition to Symbol" → "Assign
  Definition" (unchanged by the terminology rename — it already meant
  the same thing).
- "Find Orphans"' progress text now names each orphaned reference in
  turn ("Marking orphan N of M…") instead of only showing which page
  is being scanned.
- "Find Usages"' progress text now names each usage in turn ("Adding
  usage N of M…") while the report is being built, instead of sitting
  on the last "Scanning page…" message from the earlier scan step —
  same treatment "Find Orphans" already had.
- Reworded the "page X of Y" progress text shown while redefining a
  term, recovering an orphan, or marking orphans, so Y is clearly the
  count of pages involved, not the note's total page count.
- New: a **Repair Terms** sidebar button rechecks every term and
  reference across the note and corrects any that have gone stale (e.g.
  after moving ink by hand) — the same correction that otherwise only
  happens as a side effect of other operations, now available on
  demand.
- Fixed: a freshly inserted reference could sometimes never navigate
  when tapped ("Working…" flashes, nothing happens) until the plugin
  was deactivated and reactivated.
- Fixed: one "haven't selected any new name" message referred to the
  wrong marker glyph (≜ instead of the actual ≝ marker) — cosmetic
  typo, no behavior affected.
- A reference's underline is a little wider now — it looked slightly
  too tight before. Applies whether the reference was freshly inserted
  or survived a later redefine of its term.
- Fixed: tapping a reference could occasionally do nothing at all —
  no navigation, no message — for several seconds before giving up
  silently. Now fails fast (a fraction of a second) and tells you to
  try Repair Terms or deactivate/reactivate the plugin instead of
  staying silent.
- Fixed: a hung internal check could, in rare cases, leave every tap
  and every button silently doing nothing until the plugin was
  deactivated and reactivated.
- Fixed: tapping an orphaned reference only ever explained why the
  term was gone the very first time — later taps on it (or on other
  references to the same term, once it had already been noticed once)
  silently did nothing beyond the warning marker. Now explains every
  time.
- New: a symbol's own ink (its name, used to identify and reference it)
  and its "definition content" — separate ink explaining what the
  symbol actually means — are now two distinct things. Lasso new ink
  together with an existing symbol's ≝ marker and press "Assign
  Definition" to attach it as that symbol's content; pressing it again
  replaces the previous content, or (with confirmation) removes it
  without deleting the ink itself. Tapping a reference now spotlights
  both the symbol's name and its assigned content (if any) as two
  separate clear windows; tapping a symbol's own ink directly shows the
  same spotlight immediately, without navigating anywhere. Redefining a
  symbol's name never disturbs its already-assigned content, and vice
  versa.
- Fixed: tapping a symbol's own ink to inspect its definition could
  silently do nothing, most noticeably right after recovering an
  orphaned symbol — the ink was there, but the tap wasn't recognized
  until the page was revisited. Also, ink moved by hand to a new
  position or page is now picked up correctly the next time a handful
  of existing operations (redefining a symbol, assigning definition
  content, or finding a symbol's usages) run, instead of staying stuck
  recognizing only its old position.
- Fixed: tapping a reference right after its symbol's definition was cut
  and pasted onto a different page (by hand, outside the plugin) used to
  say "this symbol's definition no longer exists" and mark the reference
  orphaned, even though the definition was still there — just moved. The
  plugin now checks whether the definition exists elsewhere in the note
  before giving up, and if it finds it, repairs the reference and tells
  you to tap again to go to the right place, instead of falsely
  reporting it as gone.
- Fixed: a reference tap that gets physically intercepted by something
  else (e.g. a nearby native button, switching away from the note
  entirely) no longer gets wrongly treated as "this symbol's definition
  no longer exists" — it's now correctly recognized as inconclusive and
  does nothing, instead of marking a perfectly valid reference orphaned
  and showing a false error. A genuinely deleted definition is still
  always reported correctly either way; the message just no longer
  claims "you've been taken to where it used to be" if navigation
  didn't actually land there.
- Lassoing a text box (or other non-stroke element) together with
  handwriting and pressing "(Re)Define Symbol" is now refused outright,
  same as a selection with no handwriting at all — instead of silently
  proceeding using only the strokes.
- Fixed: recovering an orphaned symbol whose old definition content was
  left on a different page than the reference used to recover it could
  leave that old content invisibly attached to the recovered symbol —
  it would only resurface later (e.g. showing up in the two-window
  spotlight) if the definition ink ever ended up back on that same
  page. Recovery now clears old content wherever it actually is, not
  just on the page recovery happened from.
- Fixed: after the plugin repaired a reference whose definition had
  moved to a different page, tapping that same reference again kept
  showing the same "repaired" message forever instead of actually
  navigating — the repair itself worked, but the plugin kept checking
  its own outdated memory of where the definition used to be.
- If a symbol is deleted (its own ink and ≝ marker erased by hand) but
  ink it used to own — its old name ink, marker, or assigned definition
  content — is still on the page, that leftover ink no longer counts as
  belonging to it. It can now be lassoed to define a brand-new symbol,
  redefine a different symbol, or be assigned as content to a different
  symbol, exactly like any other ordinary handwriting — instead of the
  plugin still treating it as tied to the deleted symbol and refusing.
- Fixed: a tap that happened to land on both a plugin button (e.g.
  "New Symbol Reference") and a symbol's own ink underneath it could
  fire both at once, with the tap-triggered spotlight silently
  replacing the button's own still-open dialog (the picker, a result
  message, or a confirm prompt) — abandoning it and occasionally
  leaving ink unable to be drawn afterward. A tap now steps aside
  whenever the plugin is already waiting on the user for something
  else, and pressing a different button now always cleanly dismisses
  whatever was pending instead of only ever doing that for a lingering
  highlight.
- The "Working…" indicator now shows real progress ("Scanning page N
  of M…", "Updating references (page N of K)…", etc.) instead of a
  static message for an operation's whole duration — including
  switching between messages as a slow operation moves from one
  bottleneck (e.g. scanning) to the next (e.g. rewriting references),
  so it never looks stuck on a step that already finished.
- The go-to-definition highlight is now a "spotlight" — the rest of
  the screen dims to 50% dark instead of just drawing an outline
  around the definition.
- Orphaned references are no longer marked by "the first settled tap
  anywhere on the page" — only tapping directly on a specific orphaned
  reference marks that one reference, leaving others on the same page
  (even ones to the same symbol) unmarked until tapped individually.
  Tapping a reference whose definition just turned out to be gone
  (even before the plugin had itself noticed) now also shows a message
  explaining the definition no longer exists and that navigation
  landed where it used to be, and marks that reference as orphaned,
  instead of the tap silently doing nothing.
- The go-to-definition highlight is no longer written into the note
  itself — it's now a plugin overlay, dismissed by tapping anywhere
  (previously the note stayed usable and only the next settled tap on
  it swept the highlight). Noticeably faster and more responsive in
  testing, since it no longer needs a native insert/delete round-trip
  to show or clear.
- If a symbol's definition is cut and pasted onto a different page by
  hand, its references' "go to definition" navigation now gets
  corrected to the definition's new page automatically (the next time
  the plugin scans the note), instead of staying stuck pointing at
  where the definition used to be.
- "Use Defined Symbol" and "Recover an orphaned symbol" now insert the
  new copy centered on the page, instead of near the top-right.
- Lassoing one of an orphaned symbol's own references and pressing
  "Define/Rename Symbol" now offers to recover that symbol directly —
  a copy of the reference's own ink becomes the new definition, so no
  new ink needs to be drawn. A confirmation ("This action will create
  a new definition of that symbol next to this reference.") appears
  before anything is created; declining leaves everything unchanged.
  Every reference to that symbol, including the one used as the
  source, stops being orphaned. Lassoing a still-live reference this
  way now shows a clearer message ("This is a reference, not a
  definition — tap it with your finger to jump to its definition
  instead.") instead of only the old redirect hint; lassoing
  references to more than one symbol at once is refused with a
  message asking for one at a time.
- Opening "Use Defined Symbol" and redefining a symbol are both
  noticeably faster now — redefining a symbol with 6 references dropped
  from about 2 minutes 22 seconds to about 23 seconds in testing, by
  cutting redundant data reads and batching per-reference writes that
  share a page into one round trip instead of one per reference.
- Copying/pasting an already-inserted reference is now recognized as its
  own independent reference (by the next plugin operation), instead of
  being silently merged with the original it was copied from — affects
  orphan detection/reporting, and closes a case where redefining the
  symbol could silently delete one of the two.
- The "Working…" busy overlay now shows "Symbol Definition" alongside it,
  matching the sibling plugins' convention.
- "Generate Orphan Report" now removes the previous report page when a
  re-run finds no orphans left, instead of leaving it behind still
  listing already-resolved problems.
- Reconciling several copy-pasted duplicates of the same reference that
  share a page is faster — each page is now read once for the whole
  batch instead of once per duplicate.
- A symbol's definition ink is now underlined too, not just its
  references — the ≝ marker is now the sole way to tell a definition
  apart from a reference. The definition's underline is purely visual (no
  navigation, unlike a reference's).
- The ≝ definition marker is now vertically centered on the right edge of
  the definition's bounding box, instead of sitting at its top-right
  corner.
- "Generate Orphan Report" now inserts the ⚠ warning marker on every
  orphaned reference it finds, immediately — the user no longer has to
  separately visit and tap each page to reveal it.
- The orphan report's and "Define/Rename Symbol"'s result dialogs are now
  titled "Info" instead of the default "Alert".
- Redefining a symbol now reports "Symbol renamed." instead of "Symbol
  redefined."
- Lasso-toolbar button renamed "Define Symbol" → "Define/Rename Symbol",
  to make clear it also handles renaming an existing symbol.
- Sidebar button renamed "Inspect Orphans" → "Generate Orphan Report", and
  its result message simplified to "Report added to last page." instead of
  naming a specific page number.
- Orphan report is now grouped by symbol, with a small ink preview above
  each group — a copy of one of that symbol's own orphaned references —
  so the user can visually recognize which symbol is gone before deciding
  what to do about it.
- Orphan report page's rows now have a wider left margin, so they no
  longer sit under the device's left-side toolbar.
- "Inspect Orphans" no longer shows a dead-end popup — it now generates a
  report page appended to the end of the note, with one tappable entry per
  orphaned reference. Tapping an entry jumps straight to that reference's
  page, the same way tapping a normal reference does. Repeat use replaces
  the previous report page rather than piling up new ones.
- Definition marker switched from ≜ (triangle) to ≝ ("def" over a bar) —
  clearer at a glance, both on the toolbar icon and the marker placed next
  to each definition. Existing notes keep their old ≜ markers (only new or
  redefined symbols get ≝); both render and function identically, since the
  plugin identifies markers by tag, not by which glyph is displayed.
- "Go to definition" now shows a "Working…" indicator between the tap and
  the highlight appearing, instead of leaving the screen looking stuck
  during that gap.
- "Rename Symbol" is gone as a separate button — the lasso toolbar now has
  just one, "Define Symbol", which redefines an existing symbol whenever the
  selection includes its ≜ marker (and/or its old definition strokes). Two
  workflows both work: erase the old definition ink by hand first and write
  the new ink in its place, then lasso the ≜ marker with the new ink; or
  skip erasing and lasso everything together. Lassoing the marker with only
  *part* of the old ink (nothing new written) keeps just that part — useful
  for shortening a definition.
- Plugin icon redrawn: bolder strokes, pure black, and real transparency.
  The old file had no alpha channel at all — its "transparent" background
  was actually an opaque grey/white checkerboard baked into the image,
  invisible as a problem in most desktop viewers but rendering as a visible
  grey background on-device.
- New sidebar button, "Inspect Orphans", scans the whole note for references
  whose definition has been deleted and lists them grouped by their original
  symbol, with reference counts and page numbers — a note-wide complement to
  the per-page ⚠ warning below, for finding orphans without stumbling onto
  them by touch.
- Orphaned references (whose definition was manually deleted) now show a ⚠
  warning marker on the first finger tap on that page after arriving (a
  page-turn swipe or writing with the pen doesn't count — an actual tap is
  needed).
- Plugin now cleans up leftover install artifacts from previous versions on
  startup, reclaiming the space that PluginHost accumulates across reinstalls.
- New lasso-toolbar button, "Find Usages": lasso a symbol's definition
  (including its ≝ marker) to generate a report of every usage of that
  symbol across the note, in the same format as the orphan report — an
  ink preview of the definition, one tappable entry per usage, and a
  "+N more usage(s)" note if there are too many to list on one page.
  Repeat use replaces the previous usages report rather than piling up
  new ones; independent of the orphan report (generating one never
  removes the other).

### Documentation
- README now explains that the symbol table lives outside the note file,
  and that duplicating a note file directly (instead of through
  Supernote's own note-duplication feature) triggers a one-time, possibly
  slow rebuild the next time the plugin touches the copy — behavior that
  already existed, now called out for users.

### Bug fixes
- **B-073**: A narrow term's reference underline now widens visibly,
  same as any other term's. Root cause: the padding dot's offset from
  the term's own ink was scaled by the term's own width, so it shrank
  toward zero for narrow terms. Fixed with a fixed offset instead,
  dialed in on-device against both narrow and normal-width terms.
- **B-072**: Recovering an orphaned term, then later inserting a fresh
  reference from it, no longer produces an underline that's visibly
  wider/differently placed than any other reference's. Root cause:
  recovery reused the same tag for a reference's real ink and the
  invisible dot that only exists to widen that reference's own
  underline, so recovering from a reference baked the dot permanently
  into the term's own identity — every later reference then carried
  that old dot plus a new one of its own, compounding on each further
  recovery. Fixed by giving the padding dot its own distinct tag, kept
  separate from a term's own ink everywhere that matters. Terms already
  affected by this before the fix are not automatically cleaned up.
- **B-057/B-045**: Fixed a class of stuck plugin state where a result
  message (e.g. after defining from an all-non-stroke selection, or
  "Find Orphans" with none found) could fail to appear and leave the
  note unable to receive pen input at all, recoverable only by
  deactivating and reactivating the plugin. Root cause: the plugin
  closed its own view and immediately reopened it to show the message —
  a close-then-reopen that could race the native side's own, slower
  attach/detach handling. Fixed by never closing and reopening the view
  for this — the message now reuses the already-open view directly.
- **B-051**: A symbol whose definition's page index ends up beyond the
  note's total page count (e.g. after deleting pages elsewhere in the
  note) no longer gets stuck reporting "definition not found" forever.
  Root cause: a failed read of that page was treated as an
  inconclusive, possibly-transient fetch failure — indistinguishable
  from a genuinely nonexistent page, which can never succeed on retry.
  Fix: check the page index against the note's actual page count first;
  if it's out of range, fall through to the existing full-note re-anchor
  scan instead of leaving the stale page number in place.
- **B-046**: Redefining a symbol no longer leaves a copy-pasted
  duplicate reference on a different page showing stale ink. Root
  cause: the duplicate keeps its original's identity until a
  disambiguating scan catches up, which previously only ran
  opportunistically — redefine could run first and never see the
  duplicate. Fix: redefine now forces that scan first.
- **B-047**: "Find Usages" no longer undercounts a copy-pasted
  duplicate reference on a different page — same root cause and fix
  as B-046.
- **B-048**: Redefining a definition that was copy-pasted into two
  physical copies no longer corrupts both of them into a new, wrongly
  placed definition. Root cause: nothing detected the duplication, so
  the operation guessed which copy was authoritative and got it wrong.
  Fix: redefine and "Find Usages" now detect more than one physical
  definition for a symbol and refuse with an error asking the user to
  delete all but one, instead of guessing.
- **B-038**: A note's symbol definitions/references can no longer be
  silently wiped from the symbol table by a failed background scan. Root
  cause: the self-heal scan gave up after 3 pages in a row failed to
  read, treating that identically to genuinely reaching the end of the
  note — so a symbol whose page happened to hit a run of failed reads
  (even its own definition page) was wrongly concluded "deleted." Fix:
  failed reads are now retried before counting against that limit, and a
  scan that still gives up early is treated as inconclusive rather than
  proof of deletion — inconclusive results now leave the existing table
  entry untouched (and log a warning) instead of deleting it. Also
  applies to "Generate Orphan Report," which now reports it couldn't scan
  reliably instead of possibly regenerating from incomplete data.
- **B-038 (continued) / B-039**: "Use Symbol," "Generate Orphan Report,"
  and "Define/Rename Symbol" no longer get stuck indefinitely (frozen
  pen strokes, a picker whose tap silently does nothing) if the screen
  sleeps while one is showing. Root cause: the host tears down the
  plugin's view on screen sleep without telling the plugin, orphaning
  whatever was waiting on your input — nothing could ever resolve it, so
  the busy state and disabled-strokes lock never cleared. Fix: the next
  press now recognizes that specific case and cleans it up immediately,
  instead of waiting on a generic timeout (or, previously, hanging
  forever).
- **B-041**: "Generate Orphan Report" no longer fails with "Could not
  scan the note reliably" on essentially every normal note. Root cause:
  the self-heal scan (B-038's own fix) had no way to tell "genuinely
  reached the end of the note" apart from "a page that should exist
  failed to read" — reaching the true end of any note always looks like
  3 failed reads in a row, so nearly every note tripped the same
  "inconclusive" guard meant for a rare edge case. Fix: the scan now asks
  for the note's real page count up front and scans exactly that range,
  so a failure is only ever flagged as inconclusive when it happens on a
  page confirmed to actually exist.
- **B-042**: A reference copy-pasted directly on the page (not via "Use
  Symbol") and then orphaned now gets its own ⚠ marker and its own row
  in "Generate Orphan Report" per physical copy, instead of every copy
  collapsing into a single entry. Root cause: copy-pasting duplicates a
  reference's identity tag onto every copy, and disambiguating that only
  ever happened via "Use Symbol"/"Define/Rename Symbol" — orphan
  detection and warnings never triggered it, so they saw N copies as one.
- **B-043**: "Generate Orphan Report" now shows a single representative
  copy's ink in a group's preview, even when that symbol has several
  copy-pasted, not-yet-disambiguated duplicates. Root cause: B-042 made
  the report's row list and warning markers per-instance, but the
  preview still resolved every stroke sharing that reference's tag —
  since duplicates share one tag until disambiguated, this pulled in
  every copy's ink overlaid into one image.
- **B-040**: "Generate Orphan Report" no longer shows a blank page when a
  single symbol has more orphaned references than fit on one page by
  itself. It now shows that symbol's preview and as many references as
  fit, with its own "+N more" note, instead of nothing at all.
- **B-022**: "Generate Orphan Report" now reliably shows "Working…" even
  when it's the very first thing pressed after installing/restarting the
  plugin. Root cause: the plugin's own view can still be initializing at
  that point, so the busy indicator's state update had nowhere to render
  — not specific to this button, just more likely to be hit by whichever
  operation happens to run first.
- **B-036**: A pen tap on a result/info message's OK button no longer
  leaves a stray ink mark on the page underneath. Root cause: the
  message was a native dialog, and this hardware lets a pen's contact on
  a native dialog button leak through as ink independent of the touch
  layer dismissing the dialog (same mechanism as B-026). Fix: every such
  message (Define/Rename's result, Use Symbol's and Generate Orphan
  Report's busy-guard and result messages) now shows in the plugin's own
  view instead of a native dialog.
- **B-034**: References to the same symbol on one page now each get
  their own ⚠ orphan-warning marker, positioned next to that specific
  reference's own ink. Root cause: markers were grouped and placed once
  per symbol, not once per reference instance, so a page with several
  references to the same orphaned symbol only ever got a single marker
  spanning all of them.
- **B-019 / B-032**: "Go to definition" no longer risks getting stuck
  indefinitely if the device sits idle right after the tap. Root cause:
  a double-`requestAnimationFrame` wait, meant to avoid a render race
  before showing the highlight, doesn't fire while the plugin is idle —
  it could hang for 90+ seconds, then resume the moment any other button
  was pressed, corrupting whatever that later action was doing on the
  same page. Fix: removed the wait; it was never actually necessary.
- **B-016**: The "Use Symbol" picker no longer keeps listing a symbol
  whose definition was deleted mid-session. Root cause: the symbol
  table's self-heal check only ran once per file per session; a
  deletion after that first heal went unnoticed until restart. Fix:
  run the (already cheap, per-symbol/per-reference) check every time
  instead of gating it.
- **B-017**: The "Use Symbol" picker now shows a redefined symbol's new
  ink immediately, instead of a stale cached preview of the old ink.
  Fix: bust the preview image's cache at render time.
- **B-029**: "Use Symbol" now shows its "Working…" indicator immediately,
  for the entire time the picker takes to open (previously up to ~9s with
  no feedback on a note with several symbols/references). Root cause:
  the busy indicator was shown *after* a per-symbol/per-reference
  validation pass, not before it. Also hardened the indicator generally
  against a render race where the native view could be revealed before
  its "busy" state had actually painted.
- **B-028**: Renaming a symbol now correctly replaces its definition's
  underline (F-011) instead of leaving the old one behind alongside the
  new one. Root cause: the lookup used to find the old underline was
  missing that tag kind from one of its two internal filters.
- **B-025**: The "Use Symbol" picker's preview no longer shows the ≝
  marker for a redefined symbol. Root cause: the preview was captured
  from the user's own lasso selection, which always contains the marker
  during a redefine (that's how a redefine is detected in the first
  place). Fix: capture from a fresh, programmatic selection scoped to
  just the new ink's own bounding box instead.
- **B-024**: After renaming a symbol, a reference's underline now resizes
  to match its new ink, on every page — not just the page the rename was
  performed on. Root cause: the stroke link (underline) was never found
  or explicitly replaced; it was only rebuilt when a reference happened
  to sit on the same page as the rename itself. Fix: the link is now
  tagged (like the reference strokes already are) so it can be found and
  replaced directly, on any page.
- **B-023**: Renaming a symbol via the "erase old ink first" workflow no
  longer fails with "Symbol not found." Root cause: the symbol-table
  healing check only recognized the definition's stroke tags, never the
  ≝ marker left behind while the old ink is erased and new ink is being
  written — so healing concluded the definition was deleted right before
  the rename could use it. Fix: the marker's presence now also counts as
  proof the definition is intentionally still there.
- **B-013**: A symbol whose definition or a reference moved to a different
  page — from a page inserted/removed anywhere before it, cut-and-paste, or
  any other relocation — no longer gets silently dropped from the symbol
  table as "deleted." Root cause: the table only ever checked a symbol's
  *stored* page number, with no way to notice a tag had simply moved. Fix:
  on a stored-position miss, search the whole note once (memoized, so it
  only happens if something actually moved) and re-anchor by symbol id
  instead of assuming deletion.
- **B-008**: Two-finger swipe no longer crashes the note app when a highlight is
  active or the ref-rect cache is cold. Root cause: for two-finger swipes,
  `ACTION_UP` fires simultaneously with `turnPage`, so the page-change guard
  passes and `getElements` was called while native was mid-transition. Fix:
  two-finger gestures are detected via MOVE-event pointer-count and tap-distance
  checks, then skipped entirely in the finger-up handler.
- **B-007**: Two-finger swipe no longer crashes the note app. Root cause: the
  plugin was calling `getElements` on finger-down, which races with the native
  element list modification that drives the swipe. Fix: finger-down now only
  records the current page; all element work moves to finger-up, which fires
  only after the gesture is complete.
- **B-005**: Highlight frame now reliably appears when navigating across pages.
  Root cause: `getElements` returned the wrong page's elements when called
  concurrently with an in-flight page navigation. Fix: serialise
  `goToDefWithHighlight` — wait for page arrival and `reloadFile` before
  sweeping/inserting the highlight.

### Phase 6 — Reference marker
- Used symbols (references) are now identified by their stroke link underline
  alone. The ≜ annotation is no longer placed on references; it remains
  exclusively on definitions. This keeps references and their link as a single
  movable unit.

### Phase 5 — Definition marker (≜)
- Defined symbols are now marked with a ≜ text annotation at the upper-right
  corner of the definition's bounding box. The thick-stroke visual marker is
  gone; strokes stay at their natural written thickness.
- Renaming a symbol moves the ≜ to the upper-right corner of the new
  definition's bounding box and removes the old one.
- No alert is shown after defining a symbol.

### Phase 4 — Go to definition
- Finger-tapping a reference link now highlights the definition on arrival: a
  light-grey outline appears around the definition strokes when the user lands
  on its page, with no extra interaction required.
- Highlight is inserted concurrently with navigation (Promise.all + tight-poll)
  so it is visible on first arrival.
- Highlight is swept before the next plugin operation on the definition page.
- "Go to Definition" lasso button removed — finger-tap is the only path needed.

### Phase 3 — Use symbol
- Sidebar button "Use Symbol" opens a picker listing all defined symbols with
  ink previews (captured via generateLassoPreview at Define time).
- Selecting a symbol inserts a copy of its definition strokes at the top-left
  of the current page, tagged as a reference and underlined via a native stroke
  link pointing to the definition page.

### Phase 2 — Define symbol
- Lasso strokes and press "Define Symbol" to register them as a symbol.
  Definition strokes are re-inserted at 2× thickness as a visual marker.
- Symbol table stored as a tagged stroke carrier on page 0 (persists across
  restarts; rebuilt automatically from stroke tags if lost).
