# Test Cases

---

### TC-001 — Define a new symbol

```yaml
id: TC-001
title: Define a new symbol
traces_to:
  - REQ-010
  - REQ-011
  - REQ-012
  - REQ-013
steps:
  - On a blank page, write a short symbol (a few connected strokes).
  - Lasso it and press "Define/Rename Symbol".
  - Open "Use Defined Symbol" from the sidebar.
expected:
  - The ink has a ≝ marker at its right edge, vertically centered.
  - The ink is underlined (no navigation on tap).
  - The symbol appears in the "Use Defined Symbol" picker with a preview
    matching what you wrote.
last_result:
  date: 2026-07-31
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-002 — Use a defined symbol (insert a reference)

```yaml
id: TC-002
title: Use a defined symbol (insert a reference)
traces_to:
  - REQ-020
  - REQ-021
  - REQ-022
steps:
  - With at least one symbol already defined, go to a different page.
  - Press "Use Defined Symbol", pick the symbol from the picker.
  - Lasso-drag the inserted copy into place.
expected:
  - A copy of the definition's ink appears at a fixed insertion point,
    underlined (no ≝ marker).
  - After dragging it into place, it stays underlined at its new position.
last_result:
  date: 2026-07-31
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-003 — Go to definition via tap

```yaml
id: TC-003
title: Go to definition via tap
traces_to:
  - REQ-030
  - REQ-032
  - REQ-033
steps:
  - From a page with a reference, finger-tap the reference's underlined ink.
  - Observe arrival on the definition's page.
  - Tap anywhere on the screen.
expected:
  - Arrival on the definition's page is followed by a temporary
    "spotlight" — the rest of the screen dims, leaving only the
    definition's own area clear with a thin outline — visible without
    any further action.
  - That tap dismisses the highlight instead of reaching the note
    underneath (e.g. it doesn't turn the page, select ink, or leave a
    mark) — the note becomes interactable again immediately after.
last_result:
  date: 2026-08-02
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-004 — Redefine via erase-first workflow

```yaml
id: TC-004
title: Redefine via erase-first workflow
traces_to:
  - REQ-040
  - REQ-041
  - REQ-044
  - REQ-045
  - REQ-046
steps:
  - Pick a symbol with at least one reference on another page.
  - On the definition's page, erase the old ink by hand, leaving only the ≝
    marker.
  - Write new ink in its place.
  - Lasso the new ink together with the ≝ marker, press "Define/Rename Symbol".
  - Visit the reference's page.
expected:
  - The definition now shows the new ink.
  - The ≝ marker and underline are both repositioned/resized to match the new
    ink — no leftover old-sized underline.
  - The reference on the other page also now shows the new ink, underlined to
    match its new size.
last_result:
  date: 2026-07-31
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-005 — Redefine via extend workflow (old ink kept, new ink added)

```yaml
id: TC-005
title: Redefine via extend workflow (old ink kept, new ink added)
traces_to:
  - REQ-040
  - REQ-042
steps:
  - Pick a symbol with at least one reference on another page. On its definition
    page, write additional new ink near (not erasing) the old definition ink.
  - Lasso the old definition ink, the ≝ marker, and the new ink all together,
    press "Define/Rename Symbol".
expected:
  - The definition now shows both the old ink and the new ink together (nothing
    deleted) as its updated content.
  - The marker and underline are resized to match the combined ink.
  - The reference on the other page shows the same combined ink.
last_result:
  date: 2026-07-31
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-006 — Automatic on-page orphan warning (tap-triggered)

```yaml
id: TC-006
title: Automatic per-tap orphan warning (CR-019)
traces_to:
  - REQ-050
  - REQ-051
  - REQ-052
steps:
  - Define a symbol, use it as a reference on another page.
  - Erase the definition ink by hand (do not use Define/Rename Symbol).
  - Navigate to the reference's page via swipe only, then tap somewhere
    that misses the reference's own ink.
  - Finger-tap directly on the reference's own ink.
  - Tap it again.
expected:
  - No warning appears after the swipe or the miss-tap (step 3) —
    nothing on the page is marked yet.
  - After tapping the reference's own ink (step 4), a ⚠ marker appears
    next to it.
  - Repeating the tap (step 5) does not add a second ⚠ marker.
last_result:
  date: null
  checks: null
```

---

### TC-007 — Generate Orphan Report (with orphans present)

```yaml
id: TC-007
title: Generate Orphan Report (with orphans present)
traces_to:
  - REQ-031
  - REQ-060
  - REQ-061
  - REQ-062
  - REQ-063
  - REQ-064
  - REQ-065
  - REQ-066
  - REQ-069
steps:
  - Create at least one orphaned reference (as in TC-006) on a page you are not
    currently viewing.
  - From any page, press "Generate Orphan Report" and watch for the "Working…"
    indicator.
  - Visit the orphan's page directly (without using the report).
  - Run "Generate Orphan Report" again.
  - Inspect the report page's left edge against the device's own left-side
    toolbar chrome.
expected:
  - '"Working…" appears immediately on step 2, not partway through or not at all
    (see BUGS/B-022.md if this ever regresses).'
  - A report page appears at the very end of the note, grouped by symbol with an
    ink preview per group.
  - Each orphan has a tappable, page-labeled entry; tapping an entry navigates
    like a normal reference.
  - Step 3 shows the ⚠ marker already placed (from step 2's scan), without
    needing to tap.
  - The second run (step 4) replaces the report page rather than adding another.
  - Row content (preview, text, links) is not obscured by or overlapping the
    device's toolbar.
last_result:
  date: 2026-07-31
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-008 — Generate Orphan Report with zero orphans (stale report cleanup)

```yaml
id: TC-008
title: Generate Orphan Report with zero orphans (stale report cleanup)
traces_to:
  - REQ-067
steps:
  - With an existing report page from a prior run, resolve every orphan
    (redefine or otherwise make sure no orphaned references remain).
  - Press "Generate Orphan Report".
expected:
  - The stale report page is removed entirely (not just cleared to blank) — the
    note's page count decreases by one, and no report page remains.
last_result:
  date: 2026-07-31
  checks:
    - status: pass
      note: null
```

---

### TC-009 — Orphan report page-cap with many groups

```yaml
id: TC-009
title: Orphan report page-cap with many groups
traces_to:
  - REQ-068
steps:
  - Create enough distinct orphaned symbols/groups that they cannot all fit
    legibly on one report page.
  - Run "Generate Orphan Report".
expected:
  - The report shows only whole groups (never cuts a group off mid-list).
  - The report ends with a "+N more group(s) — resolve some and re-run" note
    instead of overflowing onto a second page.
last_result:
  date: 2026-07-31
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-010 — Persistence across restart

```yaml
id: TC-010
title: Persistence across restart
traces_to: [REQ-080]
steps:
  - >-
    Define a symbol, use it as a reference.
  - >-
    Power off the device (or force-stop the note app/plugin host).
  - >-
    Power back on, reopen the note.
  - >-
    Press "Use Defined Symbol" and "Go to definition" on the reference.
expected:
  - >-
    The picker still lists the symbol.
  - >-
    Tapping the reference still navigates to the correct definition
    page.
last_result:
  date: null
  checks: null
```

---

### TC-011 — Symbol scoped to a single note

```yaml
id: TC-011
title: Symbol scoped to a single note
traces_to: [REQ-090]
steps:
  - >-
    Define a symbol in note A.
  - >-
    Open a different note, B, and press "Use Defined Symbol".
expected:
  - >-
    The symbol defined in note A does not appear in note B's picker.
last_result:
  date: null
  checks: null
```

---

### TC-012 — Non-stroke content ignored on Define

```yaml
id: TC-012
title: Non-stroke content ignored on Define
traces_to: [REQ-091]
steps:
  - >-
    Lasso a selection containing handwritten strokes plus a non-stroke
    element (e.g. a picture or text box, if easily available) alongside
    plain handwriting.
  - >-
    Press "Define/Rename Symbol".
expected:
  - >-
    Only the handwritten strokes become the definition.
  - >-
    The non-stroke element is ignored.
  - >-
    The user is shown a notice that it was skipped.
last_result:
  date: null
  checks: null
```

---

### TC-013 — Survives a page insert/delete elsewhere in the note

```yaml
id: TC-013
title: Survives a page insert/delete elsewhere in the note
traces_to: [REQ-092]
known_limitation: Currently unmet — known v1 limitation, BUGS/B-013.md
steps:
  - >-
    Define a symbol on some page, and use it as a reference on a later
    page.
  - >-
    Insert or delete a page anywhere before the definition's page (e.g.
    via the device's own page-management UI, not the plugin).
  - >-
    Press "Use Defined Symbol" and "Go to definition" on the reference.
expected:
  - >-
    The symbol is still listed.
  - >-
    The reference still navigates to the definition correctly. Known to
    currently fail (B-013) — record the actual failure mode observed, if
    any, in this check's note.
last_result:
  date: null
  checks: null
```

---

### TC-014 — Copy-pasting a reference is recognized as independent (CR-006)

```yaml
id: TC-014
title: Copy-pasting a reference is recognized as independent (CR-006)
traces_to: [REQ-023, REQ-024]
steps:
  - >-
    Insert a reference via "Use Defined Symbol".
  - >-
    Copy and paste that reference's ink (device copy/paste, not the
    plugin) to create a second visual copy on the page.
  - >-
    Perform any other plugin operation (e.g. define a different symbol
    elsewhere) — this is what triggers recognition.
  - >-
    Erase the definition, then generate an orphan report.
expected:
  - >-
    The report lists two independent orphaned references, not one —
    each with its own entry, not merged with the other's count or
    preview. (CR-006: supersedes the old B-035 behavior, which merged
    them.)
last_result:
  date: null
  checks: null
```

---

### TC-015 — Multiple references to the same symbol each get their own orphan warning

```yaml
id: TC-015
title: Multiple references to the same symbol each get their own orphan warning
traces_to: [REQ-050, REQ-051, REQ-052]
steps:
  - >-
    Insert several references (3+) to the same symbol on one page, each
    via a separate "Use Defined Symbol" press (not copy/paste).
  - >-
    Erase the definition by hand.
  - >-
    Finger-tap directly on just one of the references' own ink.
expected:
  - >-
    Only the tapped reference gets a ⚠ marker, positioned next to that
    specific instance's own ink — the other, not-yet-tapped references
    to the same symbol remain unmarked (REQ-051). (B-034: previously,
    before per-instance precision existed at all, all references to the
    same symbol shared a single marker spanning all of them.)
last_result:
  date: null
  checks: null
```

---

### TC-016 — Redefining a symbol updates a disambiguated copy-paste independently

```yaml
id: TC-016
title: Redefining a symbol updates a disambiguated copy-paste independently
traces_to: [REQ-023, REQ-044]
steps:
  - >-
    Insert a reference via "Use Defined Symbol".
  - >-
    Copy and paste that reference's ink to create a second visual copy.
  - >-
    Perform any other plugin operation, to trigger recognition (CR-006).
  - >-
    Redefine the symbol (erase-first or extend workflow).
  - >-
    Visit both the original reference's location and the pasted copy's
    location.
expected:
  - >-
    The original reference shows the new ink, correctly underlined — it
    does not disappear or show only partial/old ink.
  - >-
    The pasted copy shows the new ink, correctly underlined — it does
    not disappear or show only partial/old ink. (CR-006: previously,
    redefining while an undetected duplicate existed could silently
    delete one of the two.)
last_result:
  date: null
  checks: null
```

---

### TC-017 — Dismissing a result/busy message with the pen leaves no stray ink (B-036)

```yaml
id: TC-017
title: Dismissing a result/busy message with the pen leaves no stray ink (B-036)
traces_to:
  - REQ-103
  - "B-036 (no REQ — pure hardware/robustness detail, not plugin behavior)"
steps:
  - >-
    Run "Generate Orphan Report" with at least one orphaned reference
    present, then pen-tap the resulting message's OK button.
  - >-
    Run "Generate Orphan Report" again with zero orphans present
    (immediately after the previous step, or on a page with none), then
    pen-tap OK.
  - >-
    While one operation is still busy, press a different sidebar button
    so it hits the "Busy — please wait." guard (CR-021: no OK button —
    just watch it, don't tap anything).
expected:
  - >-
    Step 1's message (orphans-present report) displays correctly in the
    plugin's own view (not a native dialog); pen-tapping OK leaves no
    stray ink stroke on the page underneath.
  - >-
    Step 2's message (no-orphans report) displays correctly in the
    plugin's own view; pen-tapping OK leaves no stray ink stroke.
  - >-
    Step 3's notice ("Busy — please wait.") displays correctly in the
    plugin's own view and disappears on its own after a short delay,
    without needing a tap.
last_result:
  date: null
  checks: null
```

---

### TC-018 — Reference navigation stays correct after its definition moves (CR-015)

```yaml
id: TC-018
title: Reference navigation stays correct after its definition moves (CR-015)
traces_to:
  - REQ-101
  - REQ-102
steps:
  - Define a symbol, use it as a reference on a different page.
  - On the definition's page, lasso the definition and cut it, then
    paste it onto a different page (not via "Define/Rename Symbol").
  - Press "Use Defined Symbol" (or any other plugin operation) to
    trigger a scan.
  - Finger-tap the reference.
expected:
  - The tap navigates to the definition's new page, not the page it
    used to be on.
last_result:
  date: 2026-08-01
  checks:
    - status: pass
      note: null
```

---

### TC-019 — Starting a different operation dismisses a lingering highlight (CR-018)

```yaml
id: TC-019
title: Starting a different operation dismisses a lingering highlight (CR-018)
traces_to:
  - REQ-034
steps:
  - From a page with a reference, finger-tap the reference to trigger the
    highlight.
  - Without tapping to dismiss it, press a sidebar or lasso-toolbar button
    (e.g. "Use Defined Symbol").
expected:
  - The new operation proceeds normally (its own picker/message appears)
    instead of showing "Busy — please wait.".
  - The highlight is gone — the underlying note is interactable again once
    the new operation's own UI is dismissed.
last_result:
  date: null
  checks: null
```

---

### TC-020 — Recovers when a definition's page index ends up past the note's page count (B-051)

```yaml
id: TC-020
title: Recovers when a definition's page index ends up past the note's page count (B-051)
traces_to:
  - REQ-080
steps:
  - Define a symbol on some page, with several other pages after it in
    the note.
  - Delete pages from the note such that the definition's own page
    index would now be beyond the note's new total page count (e.g.
    delete enough trailing pages, or pages positioned so the shift
    pushes the definition's original index out of range).
  - Press "Use Defined Symbol".
expected:
  - The symbol still appears in the picker with a working preview, and
    inserting a reference still succeeds — the plugin finds the
    definition on its actual current page instead of reporting it
    missing.
last_result:
  date: 2026-08-02
  checks:
    - status: pass
      note: null
```

---

### TC-021 — Tapping a reference marks it orphaned if the definition turns out to be gone (REQ-053/REQ-054)

```yaml
id: TC-021
title: Tapping a reference marks it orphaned if the definition turns out to be gone (REQ-053/REQ-054)
traces_to:
  - REQ-053
  - REQ-054
steps:
  - Define a symbol, use it as a reference on another page.
  - Without pressing any plugin button in between, erase the
    definition ink by hand.
  - Finger-tap the reference.
expected:
  - Navigation still lands on the definition's old page (expected —
    not preventable).
  - A message appears explaining the definition no longer exists and
    that this is where it used to be.
  - After dismissing the message, going back to the reference's own
    page shows it now has a ⚠ marker — it's treated as orphaned even
    though the plugin hadn't yet noticed the definition was gone
    before this tap.
last_result:
  date: null
  checks: null
```

---

### TC-022 — Working indicator reflects every slow step in sequence (REQ-104)

```yaml
id: TC-022
title: Working indicator reflects every slow step in sequence (REQ-104)
traces_to:
  - REQ-104
steps:
  - Define a symbol and use it as a reference on several (5+)
    different pages.
  - Redefine that symbol (new ink, same ≝ marker, "Define/Rename
    Symbol").
  - Watch the "Working…" indicator for the whole operation, start to
    finish.
expected:
  - The indicator's text changes more than once as the operation
    progresses — first reflecting the initial scan ("Scanning page N
    of M…"), then reflecting the per-page reference rebuild
    ("Updating references (page N of K)…") — not just the scan
    followed by a long stretch of unchanging text while the (slower)
    reference-updating work happens silently.
last_result:
  date: 2026-08-02
  checks:
    - status: pass
      note: null
```
