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
  - Lasso it and press "(Re)Define Symbol".
  - Open "New Symbol Reference" from the sidebar.
expected:
  - The ink has a ≝ marker at its right edge, vertically centered.
  - The ink is underlined (no navigation on tap).
  - The symbol appears in the "New Symbol Reference" picker with a preview matching
    what you wrote.
last_result:
  date: 2026-08-03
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
  - "CR-041 (no REQ — underline width is a visual/implementation detail,
    not user-facing plugin behavior)"
steps:
  - With at least one symbol already defined, go to a different page.
  - Press "New Symbol Reference", pick the symbol from the picker.
  - Lasso-drag the inserted copy into place.
  - Hand-erase the inserted reference's visible ink completely.
expected:
  - A copy of the definition's ink appears at a fixed insertion point,
    underlined (no ≝ marker) — the underline visibly extends a little
    past the ink's own edge, not tight against it.
  - After dragging it into place, it stays underlined at its new position.
  - Erasing leaves nothing behind — no stray marks, no leftover
    elements at that spot.
last_result:
  date: null
  checks: null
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
  - Arrival on the definition's page is followed by a temporary "spotlight" —
    the rest of the screen dims, leaving only the definition's own area clear
    with a thin outline — visible without any further action.
  - That tap dismisses the highlight instead of reaching the note underneath
    (e.g. it doesn't turn the page, select ink, or leave a mark) — the note
    becomes interactable again immediately after.
last_result:
  date: 2026-08-03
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
  - Lasso the new ink together with the ≝ marker, press "(Re)Define Symbol".
  - Visit the reference's page.
expected:
  - The definition now shows the new ink.
  - The ≝ marker and underline are both repositioned/resized to match the new
    ink — no leftover old-sized underline.
  - The reference on the other page also now shows the new ink, underlined to
    match its new size.
last_result:
  date: 2026-08-03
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
    press "(Re)Define Symbol".
expected:
  - The definition now shows both the old ink and the new ink together (nothing
    deleted) as its updated content.
  - The marker and underline are resized to match the combined ink.
  - The reference on the other page shows the same combined ink.
last_result:
  date: 2026-08-03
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
  - Erase the definition ink by hand (do not use (Re)Define Symbol).
  - Navigate to the reference's page via swipe only, then tap somewhere that
    misses the reference's own ink.
  - Finger-tap directly on the reference's own ink.
  - Tap it again.
expected:
  - No warning appears after the swipe or the miss-tap (step 3) — nothing on the
    page is marked yet.
  - After tapping the reference's own ink (step 4), a ⚠ marker appears next to
    it.
  - Repeating the tap (step 5) does not add a second ⚠ marker.
last_result:
  date: 2026-08-03
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-007 — Find Orphans (with orphans present)

```yaml
id: TC-007
title: Find Orphans (with orphans present)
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
  - From any page, press "Find Orphans" and watch for the "Working…" indicator.
  - Visit the orphan's page directly (without using the report).
  - Run "Find Orphans" again.
  - Inspect the report page's left edge against the device's own left-side
    toolbar chrome.
expected:
  - '"Working…" appears immediately on step 2, not partway through or not at all.'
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
  date: 2026-08-03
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

### TC-008 — Find Orphans with zero orphans (stale report cleanup)

```yaml
id: TC-008
title: Find Orphans with zero orphans (stale report cleanup)
traces_to:
  - REQ-067
steps:
  - With an existing report page from a prior run, resolve every orphan
    (redefine or otherwise make sure no orphaned references remain).
  - Press "Find Orphans".
expected:
  - The stale report page is removed entirely (not just cleared to blank) — the
    note's page count decreases by one, and no report page remains.
last_result:
  date: 2026-08-03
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
  - Run "Find Orphans".
expected:
  - The report shows only whole groups (never cuts a group off mid-list).
  - The report ends with a "+N more group(s) — resolve some and re-run" note
    instead of overflowing onto a second page.
last_result:
  date: 2026-08-03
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
traces_to:
  - REQ-080
steps:
  - Define a symbol, use it as a reference.
  - Power off the device (or force-stop the note app/plugin host).
  - Power back on, reopen the note.
  - Press "New Symbol Reference" and "Go to definition" on the reference.
expected:
  - The picker still lists the symbol.
  - Tapping the reference still navigates to the correct definition page.
last_result:
  date: 2026-08-03
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-011 — Symbol scoped to a single note

```yaml
id: TC-011
title: Symbol scoped to a single note
traces_to:
  - REQ-090
steps:
  - Define a symbol in note A.
  - Open a different note, B, and press "New Symbol Reference".
expected:
  - The symbol defined in note A does not appear in note B's picker.
last_result:
  date: 2026-08-03
  checks:
    - status: pass
      note: null
```

---

### TC-012 — Non-stroke-only and mixed Define selections are both refused

```yaml
id: TC-012
title: Non-stroke-only and mixed Define selections are both refused
traces_to: [REQ-091, REQ-140, REQ-141]
steps:
  - >-
    Lasso a selection containing only a non-stroke element (e.g. a text
    box), no handwritten strokes at all. Press "(Re)Define Symbol".
  - >-
    Lasso a selection containing handwritten strokes plus a non-stroke
    element together. Press "(Re)Define Symbol".
expected:
  - >-
    Step 1: refused with a message asking to lasso handwriting instead —
    nothing is defined.
  - >-
    Step 2: refused outright with a message explaining the mix — nothing
    is defined, the strokes are not used on their own.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-013 — Survives a page insert/delete elsewhere in the note

```yaml
id: TC-013
title: Survives a page insert/delete elsewhere in the note
traces_to:
  - REQ-092
steps:
  - Define a symbol on some page, and use it as a reference on a later page.
  - Insert or delete a page anywhere before the definition's page (e.g. via the
    device's own page-management UI, not the plugin).
  - Press "New Symbol Reference" and "Go to definition" on the reference.
expected:
  - The symbol is still listed.
  - The reference still navigates to the definition correctly.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-014 — Copy-pasting a reference is recognized as independent (CR-006)

```yaml
id: TC-014
title: Copy-pasting a reference is recognized as independent (CR-006)
traces_to:
  - REQ-023
  - REQ-024
steps:
  - Insert a reference via "New Symbol Reference".
  - Copy and paste that reference's ink (device copy/paste, not the plugin) to
    create a second visual copy on the page.
  - Perform any other plugin operation (e.g. define a different symbol
    elsewhere) — this is what triggers recognition.
  - Erase the definition, then generate an orphan report.
expected:
  - The report lists two independent orphaned references, not one — each with
    its own entry, not merged with the other's count or preview.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
```

---

### TC-015 — Multiple references to the same symbol each get their own orphan warning

```yaml
id: TC-015
title: Multiple references to the same symbol each get their own orphan warning
traces_to:
  - REQ-050
  - REQ-051
  - REQ-052
steps:
  - Insert several references (3+) to the same symbol on one page, each via a
    separate "New Symbol Reference" press (not copy/paste).
  - Erase the definition by hand.
  - Finger-tap directly on just one of the references' own ink.
expected:
  - Only the tapped reference gets a ⚠ marker, positioned next to that specific
    instance's own ink — the other, not-yet-tapped references to the same symbol
    remain unmarked (REQ-051).
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
```

---

### TC-016 — Redefining a symbol updates a disambiguated copy-paste independently

```yaml
id: TC-016
title: Redefining a symbol updates a disambiguated copy-paste independently
traces_to:
  - REQ-023
  - REQ-044
steps:
  - Insert a reference via "New Symbol Reference".
  - Copy and paste that reference's ink to create a second visual copy.
  - Perform any other plugin operation, to trigger recognition (CR-006).
  - Redefine the symbol (erase-first or extend workflow).
  - Visit both the original reference's location and the pasted copy's location.
expected:
  - The original reference shows the new ink, correctly underlined — it does not
    disappear or show only partial/old ink.
  - "The pasted copy shows the new ink, correctly underlined — it does not
    disappear or show only partial/old ink. (CR-006: previously, redefining
    while an undetected duplicate existed could silently delete one of the
    two.)"
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-017 — Dismissing a result/busy message with the pen leaves no stray ink

```yaml
id: TC-017
title: Dismissing a result/busy message with the pen leaves no stray ink
traces_to:
  - REQ-103
  - B-036 (no REQ — pure hardware/robustness detail, not plugin behavior)
steps:
  - Run "Find Orphans" with at least one orphaned reference present, then
    pen-tap the resulting message's OK button.
  - Run "Find Orphans" again with zero orphans present (immediately after the
    previous step, or on a page with none), then pen-tap OK.
  - "While one operation is still busy, press a different sidebar button so it
    hits the \"Busy — please wait.\" guard (CR-021: no OK button — just watch
    it, don't tap anything)."
expected:
  - Step 1's message (orphans-present report) displays correctly in the plugin's
    own view (not a native dialog); pen-tapping OK leaves no stray ink stroke on
    the page underneath.
  - Step 2's message (no-orphans report) displays correctly in the plugin's own
    view; pen-tapping OK leaves no stray ink stroke.
  - Step 3's notice ("Busy — please wait.") displays correctly in the plugin's
    own view and disappears on its own after a short delay, without needing a
    tap.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-018 — Reference navigation stays correct after its definition moves (CR-015)

```yaml
id: TC-018
title: Reference navigation stays correct after its definition moves (CR-015)
traces_to:
  - REQ-101
  - REQ-102
  - REQ-093
steps:
  - Define a symbol, use it as a reference on a different page.
  - On the definition's page, lasso the definition and cut it, then
    paste it onto a different page (not via "(Re)Define Symbol").
  - Press "New Symbol Reference" (or any other plugin operation) to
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
  - Without tapping to dismiss it, press a sidebar or lasso-toolbar button (e.g.
    "New Symbol Reference").
expected:
  - The new operation proceeds normally (its own picker/message appears) instead
    of showing "Busy — please wait.".
  - The highlight is gone — the underlying note is interactable again once the
    new operation's own UI is dismissed.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-020 — Recovers when a definition's page index ends up past the note's page count

```yaml
id: TC-020
title: Recovers when a definition's page index ends up past the note's page count
traces_to:
  - REQ-080
steps:
  - Define a symbol on some page, with several other pages after it in
    the note.
  - Delete pages from the note such that the definition's own page
    index would now be beyond the note's new total page count (e.g.
    delete enough trailing pages, or pages positioned so the shift
    pushes the definition's original index out of range).
  - Press "New Symbol Reference".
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
title: Tapping a reference marks it orphaned if the definition turns out to be
  gone (REQ-053/REQ-054)
traces_to:
  - REQ-053
  - REQ-054
steps:
  - Define a symbol, use it as a reference on another page.
  - Without pressing any plugin button in between, erase the definition ink by
    hand.
  - Finger-tap the reference.
expected:
  - Navigation still lands on the definition's old page (expected — not
    preventable).
  - A message appears explaining the definition no longer exists and that this
    is where it used to be.
  - After dismissing the message, going back to the reference's own page shows
    it now has a ⚠ marker — it's treated as orphaned even though the plugin
    hadn't yet noticed the definition was gone before this tap.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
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
  - Redefine that symbol (new ink, same ≝ marker, "(Re)Define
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

---

### TC-023 — (Re)Define Symbol refuses a selection spanning two symbols (REQ-118)

```yaml
id: TC-023
title: (Re)Define Symbol refuses a selection spanning two symbols (REQ-118)
traces_to:
  - REQ-118
steps:
  - Define two separate symbols, A and B, on the same page.
  - Lasso a selection that includes ink/marker from both A and B (e.g. a
    rectangle spanning both).
  - Press "(Re)Define Symbol".
expected:
  - The operation is refused with a message asking to lasso one symbol's ink at
    a time — neither A nor B is modified.
  - Re-lassoing just A's own ink and marker and pressing "(Re)Define Symbol"
    again redefines A normally, unaffected by the earlier refusal.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-024 — Assign definition content to a symbol (fresh)

```yaml
id: TC-024
title: Assign definition content to a symbol (fresh)
traces_to:
  - REQ-105
  - REQ-106
steps:
  - Define a symbol on some page.
  - Elsewhere on the same page, write fresh ink meant to become its definition
    content.
  - Lasso that new ink together with the symbol's ≝ marker, press "Assign
    Definition".
  - Tap the symbol's own ink.
expected:
  - No refusal — the new ink becomes the symbol's definition content.
  - Tapping the symbol shows a two-window spotlight — one around its own name
    ink, one around the newly assigned content.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-025 — Reassigning replaces previous content; reselected ink is kept (REQ-106, REQ-115)

```yaml
id: TC-025
title: Reassigning replaces previous content; reselected ink is kept
traces_to:
  - REQ-106
  - REQ-115
steps:
  - With a symbol that already has definition content assigned (TC-024), write
    additional new ink near the existing content.
  - Lasso the symbol's marker, the existing content ink, and the new ink all
    together, press "Assign Definition".
  - Tap the symbol.
expected:
  - The new definition content includes both the reselected old content and the
    new ink — nothing discarded.
  - The spotlight's content window covers the combined ink.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-026 — Assign refuses a selection spanning two symbols (REQ-111)

```yaml
id: TC-026
title: Assign refuses a selection spanning two symbols
traces_to:
  - REQ-111
steps:
  - Define two symbols, A and B, on the same page.
  - Lasso a selection that includes both A's and B's ≝ markers.
  - Press "Assign Definition".
expected:
  - Refused with a message asking to select one symbol's marker at a time.
    Neither symbol's definition content changes.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
```

---

### TC-027 — Assign refuses an empty selection with no existing content (REQ-112)

```yaml
id: TC-027
title: Assign refuses an empty selection with no existing content
traces_to:
  - REQ-112
steps:
  - Pick a symbol with no definition content assigned.
  - Lasso just its ≝ marker (no other untagged ink).
  - Press "Assign Definition".
expected:
  - Refused with a message asking to include the ink meant to become the
    definition content. Nothing changes.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
```

---

### TC-028 — Unassigning definition content confirms first and preserves the ink (REQ-116, REQ-119)

```yaml
id: TC-028
title: Unassigning definition content confirms first and preserves the ink
traces_to:
  - REQ-116
  - REQ-119
steps:
  - Pick a symbol with definition content assigned.
  - Lasso just its ≝ marker (leaving out the content ink), press "Assign
    Definition".
  - Decline the confirmation dialog.
  - Repeat steps 2, this time confirm.
expected:
  - Declining leaves the existing content untouched — tapping the symbol still
    shows the two-window spotlight.
  - Confirming reverts the symbol to no definition content (tapping it now shows
    only the single name-rect window), but the content ink itself remains
    visible on the page as ordinary strokes, not deleted — it can be lassoed
    again for an unrelated purpose.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-029 — Assign refuses on a duplicated definition (REQ-113)

```yaml
id: TC-029
title: Assign refuses on a duplicated definition
traces_to:
  - REQ-113
steps:
  - Pick a defined symbol. Lasso its own ink together with its ≝ marker, copy
    it, and paste the copy elsewhere (same or different page) — two physical
    copies now share one identity.
  - Lasso either copy's ≝ marker together with some fresh ink.
  - Press "Assign Definition".
expected:
  - Refused with the same "more than one definition exists for this symbol
    (pages …) — delete all but one copy first" message "(Re)Define Symbol" gives
    for this situation (REQ-048). No definition content is assigned.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
```

---

### TC-030 — Redefining a symbol's own ink does not remove its assigned definition content (REQ-107, REQ-117)

```yaml
id: TC-030
title: Redefining a symbol's own ink does not remove its assigned definition content
traces_to:
  - REQ-107
  - REQ-117
steps:
  - Pick a symbol with definition content assigned.
  - Redefine the symbol's own name ink (erase-first or extend workflow) without
    touching the content ink.
  - Separately, redefine it again, this time deliberately sweeping the content
    ink into the redefine selection along with the marker and new name ink.
expected:
  - After the first redefine, the definition content is unaffected (spotlight
    still shows both windows, content unchanged).
  - After the second redefine, the content ink swept into the selection is left
    untouched as the symbol's content — it does not become part of the new name
    ink.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-031 — Reference tap shows both the name and content spotlight windows (REQ-108)

```yaml
id: TC-031
title: Reference tap shows both the name and content spotlight windows
traces_to:
  - REQ-108
steps:
  - Pick a symbol with definition content assigned, referenced on another page.
  - Finger-tap the reference.
expected:
  - Navigates to the definition's page; the spotlight shows two separate clear
    windows — one around the name ink, one around the assigned content — not
    merged into a single combined area.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
```

---

### TC-032 — Tapping a symbol's own ink shows its spotlight directly (REQ-109, REQ-110)

```yaml
id: TC-032
title: Tapping a symbol's own ink shows its spotlight directly
traces_to:
  - REQ-109
  - REQ-110
steps:
  - Tap a symbol's own name ink directly (not a reference to it) — once for a
    symbol that has definition content assigned, once for one that doesn't.
expected:
  - The spotlight appears immediately, without navigating anywhere.
  - With content assigned — two windows (name + content). Without — only the
    single name-rect window, no second, empty window.
last_result:
  date: 2026-08-04
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-033 — Orphan recovery does not carry over previously assigned definition content (REQ-114)

```yaml
id: TC-033
title: Orphan recovery does not carry over previously assigned definition content
traces_to:
  - REQ-114
steps:
  - Define a symbol with content assigned on one page (confirm via the
    two-window spotlight), then use it as a reference on a different page.
  - Erase the symbol's own ink and ≝ marker by hand on the definition's page,
    leaving the content ink untouched — the reference becomes orphaned.
  - Lasso the orphaned reference and press "(Re)Define Symbol", confirm the
    recovery prompt — this recreates the definition on the reference's page, a
    different page than the old content.
  - Cut the newly recovered definition's ink and paste it onto the same page as
    the old, untouched content ink.
  - Tap the reference.
expected:
  - The symbol's own ink is recreated and the reference stops being orphaned.
  - After navigating to the recovered (and relocated) definition, only the
    single name-rect spotlight shows — the old definition content is not carried
    over to the recovered symbol, even though it now shares a page with it.
last_result:
  date: 2026-08-05
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-034 — Tap-on-def stays correct right after create/redefine/recovery, and after a hand-move

```yaml
id: TC-034
title: Tap-on-def stays correct right after create/redefine/recovery, and after
  a hand-move
traces_to:
  - REQ-109
steps:
  - On a page you've already interacted with (e.g. tapped something else on it
    first), lasso plain handwriting and press "(Re)Define Symbol" to create a
    fresh symbol. Immediately tap its own new ink.
  - On an already-viewed page, redefine an existing symbol (lasso its marker +
    new ink). Immediately tap its own new ink.
  - Recover an orphaned symbol (lasso one of its orphaned references,
    "(Re)Define Symbol", confirm). Immediately tap its recreated ink.
  - Move a symbol's own ink by hand to a new position or page. Trigger any one
    of Redefine (on an existing symbol)/Assign Definition/Find Usages once (for
    anything). Tap the ink's new position, then its former position.
expected:
  - Case 1 (fresh define) — the spotlight fires immediately on the new ink, not
    silently doing nothing.
  - Case 2 (redefine) — the spotlight fires immediately on the new ink, not
    silently doing nothing.
  - Case 3 (orphan recovery) — the spotlight fires immediately on the new ink,
    not silently doing nothing.
  - Case 4 (hand-moved ink) — after the triggering operation runs once, tapping
    the new position shows the spotlight and tapping the former position no
    longer does.
last_result:
  date: 2026-08-05
  checks:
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

### TC-035 — An intercepted tap does nothing observable; a confirmed deletion is still reported correctly either way

```yaml
id: TC-035
title: An intercepted tap does nothing observable; a confirmed deletion is still
  reported correctly either way
traces_to:
  - REQ-054
  - REQ-120
  - REQ-121
steps:
  - Baseline (unchanged case) — tap a reference whose definition was erased by
    hand. Confirm the existing exact message and orphan marking still happen
    (REQ-053/054).
  - This case can't be triggered on demand, so just watch for it
    opportunistically — if a tap on a perfectly valid reference happens to also
    hit some other native UI and switches away from the note (e.g. it opens
    Settings), check what happened to that reference once you return — no orphan
    marker should have been added and no error message should have appeared
    (REQ-121).
expected:
  - Step 1 (the unchanged case) behaves identically to before this fix — message
    says "...you've been taken to the page it used to be on.", and the reference
    is marked orphaned.
  - Step 2 (the intercepted case) produces silence — no marker, no message, no
    corruption of a valid reference's state.
last_result:
  date: 2026-08-05
  checks:
    - status: pass
      note: null
    - status: fail
      note: impossible to catch everything, need a fix at SDK level
```

---

### TC-036 — Tapping a reference repairs it live when its definition has moved, instead of reporting it gone (CR-028)

```yaml
id: TC-036
title: Tapping a reference repairs it live when its definition has moved,
  instead of reporting it gone
traces_to:
  - REQ-130
  - REQ-131
  - REQ-132
  - REQ-133
  - REQ-053
steps:
  - Define a symbol, use it as a reference on a different page, then cut the
    definition's ink so the reference becomes orphaned.
  - Lasso the orphaned reference and press "(Re)Define Symbol" to recreate the
    definition from it.
  - Cut the newly created definition's ink again, and paste it onto a different
    page (not via any plugin button).
  - Finger-tap the reference (without pressing any plugin button in between).
  - Finger-tap the same reference again.
  - Regression check A - tap a different reference whose definition is still
    exactly where expected.
  - Regression check B - tap a reference whose definition was erased by hand
    (not moved, genuinely gone).
expected:
  - After the first tap, a brief "Working…" indicator appears, then a message
    says the definition has moved and the reference has been repaired, asking to
    tap again, instead of "no longer exists" - and no orphan marker is added.
  - After the second tap, navigation goes straight to the definition's new page
    and shows the highlight normally.
  - Regression check A navigates instantly with no "Working…" indicator (the new
    check must not run on the common path).
  - Regression check B still shows the existing "no longer exists" message and
    orphan marker, unchanged (REQ-053/054).
last_result:
  date: 2026-08-05
  checks:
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

### TC-037 — A result message right after a busy operation always appears and never leaves the plugin stuck

```yaml
id: TC-037
title: A result message right after a busy operation always appears and never
  leaves the plugin stuck
traces_to:
  - B-057 (no REQ — view-lifecycle robustness/implementation detail, not plugin
    behavior)
  - B-045 (no REQ — same reason)
steps:
  - Lasso a text-box-only selection and press "(Re)Define Symbol" several times
    in quick succession (fast back-to-back, minimal pause between presses).
  - Press "New Symbol Reference" on a note with no defined symbols, several
    times in quick succession.
  - Press "Find Orphans" on a note with zero orphans, several times in quick
    succession.
expected:
  - Every attempt in all three steps shows its result message fully rendered,
    with a visible OK button you can tap to dismiss it.
  - After each dismissal, drawing/note interaction works normally — never left
    stuck or unresponsive.
last_result:
  date: 2026-08-05
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-038 — Find Orphans' marking pass names which reference, not just the page (CR-030)

```yaml
id: TC-038
title: Find Orphans' marking pass names which reference, not just the page
traces_to:
  - REQ-104
steps:
  - Create at least two orphaned references on the same page (and, ideally,
    orphans on at least one other page too).
  - Press "Find Orphans" and watch the "Working…" indicator during the marking
    pass (after the report itself is generated).
expected:
  - The indicator reads "Marking orphan N of M on page X of Y" — naming which
    reference on the page, not just "Marking orphans (page X of Y)".
last_result:
  date: 2026-08-05
  checks:
    - status: pass
      note: null
```

---

### TC-039 — Find Usages generates a report of every reference to a symbol

```yaml
id: TC-039
title: Find Usages generates a report of every reference to a symbol
traces_to:
  - REQ-070
  - REQ-031
  - REQ-071
  - REQ-072
  - REQ-073
  - REQ-074
  - REQ-075
  - REQ-078
steps:
  - Define a symbol and insert 3+ references to it across different pages,
    including at least one page you haven't visited since.
  - Lasso the symbol's definition (including its ≝ marker) and press "Find
    Usages"; watch for the "Working…" indicator during the scan.
  - Tap one of the report's entries.
  - Go back, lasso the same definition again, press "Find Usages" again.
  - Define a second, different symbol and run "Find Usages" on it.
  - Copy-paste the first symbol's definition to create a duplicate (two physical
    copies sharing one identity), then lasso either copy's marker and press
    "Find Usages".
expected:
  - "\"Working…\" appears during the scan; a report page appears at the end of
    the note, starting with an ink preview of the symbol's own definition,
    followed by one tappable entry per usage, each labeled with its page
    number."
  - Tapping an entry navigates to that reference's page, like a normal reference.
  - The second run on the same symbol (step 4) replaces the previous report page
    rather than adding another.
  - Running it for the second symbol (step 5) also replaces the first symbol's
    report page — there is at most one usages-report page at a time, even across
    different symbols.
  - Step 6 (duplicated definition) is refused with the same "more than one
    definition" message "(Re)Define Symbol" gives for this situation — no report
    generated.
last_result:
  date: 2026-08-05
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
```

---

### TC-040 — Find Usages with zero usages, and page-cap with many usages

```yaml
id: TC-040
title: Find Usages with zero usages, and page-cap with many usages
traces_to:
  - REQ-076
  - REQ-077
steps:
  - Define a symbol with no references to it anywhere, and press "Find Usages"
    on it.
  - With an existing usages-report page from a prior run, define a symbol and
    reference it enough times (or reuse step 1's symbol) that references still
    exist somewhere, then re-run "Find Usages" on a symbol with zero usages
    again.
  - Define a symbol and reference it enough times that the usages list cannot
    all fit legibly on one report page, then run "Find Usages".
expected:
  - 'Step 1: the report says "No usages found for this symbol." instead of
    showing an empty page.'
  - "Step 2: if a previous usages-report page existed, it is removed entirely
    (not left behind) when the new zero-usages result replaces it."
  - 'Step 3: the report shows as many usages as fit, then says "+N more usage(s)
    — not shown" instead of growing unbounded or spilling onto additional
    pages.'
last_result:
  date: 2026-08-05
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-041 — Recover an orphaned symbol from one of its own references

```yaml
id: TC-041
title: Recover an orphaned symbol from one of its own references
traces_to:
  - REQ-094
  - REQ-095
  - REQ-096
  - REQ-097
  - REQ-098
  - REQ-099
steps:
  - Define two symbols, A and B, each referenced on at least one other page;
    erase both definitions by hand so all their references become orphaned
    (leave at least one reference to each unmarked — don't tap it first).
  - Lasso a selection containing orphaned references to both A and B together,
    press "(Re)Define Symbol".
  - Lasso a reference to a symbol that still has a live definition (not actually
    orphaned) and press "(Re)Define Symbol".
  - Lasso a single orphaned reference to A and press "(Re)Define Symbol";
    decline the confirmation dialog.
  - Repeat step 4 on the same reference, this time confirm.
  - Check A's other reference(s) elsewhere in the note, including any already
    ⚠-marked and any not yet tapped.
expected:
  - Step 2 is refused with a message asking to select references to only one
    symbol at a time — nothing created.
  - Step 3 creates/changes nothing — the user is told this is a reference, not
    something "(Re)Define Symbol" can act on directly, and pointed at tapping it
    to jump to its definition instead.
  - "Step 4 (decline): nothing changes."
  - "Step 5 (confirm): a new definition for A is created from a copy of the
    lassoed reference's own ink, centered on the page — no new ink needed from
    the user."
  - "Step 6: every reference to A — including the one used as the recovery
    source, and any others (already ⚠-marked or not) — stops being orphaned;
    existing ⚠ markers are removed."
last_result:
  date: 2026-08-05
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
```

---

### TC-042 — First use on a note with pre-existing tags but no plugin record (REQ-100)

```yaml
id: TC-042
title: First use on a note with pre-existing tags but no plugin record
traces_to:
  - REQ-100
steps:
  - Define a symbol and insert at least one reference to it in note A; confirm
    it works normally (picker shows it, tap navigates).
  - Duplicate note A's underlying `.note` file directly (device file manager /
    any copy method other than Supernote's own "duplicate note" feature) to
    produce note B containing the same tagged ink but no corresponding entry in
    the plugin's own storage.
  - Open note B and press "New Symbol Reference" (or any other plugin operation).
  - Perform a second plugin operation on note B.
expected:
  - On the first operation (step 3), the plugin detects it has no record for
    note B, scans its content, finds the existing definition(s) and
    reference(s), restores them, and tells the user how many symbols were
    recovered — instead of treating the note as having no symbols.
  - The symbol appears correctly in the picker and its reference still navigates
    to the definition normally afterward.
  - The second operation (step 4) does not repeat the "recovered N symbols"
    message — the check only runs once per note.
last_result:
  date: 2026-08-05
  checks:
    - status: pass
      note: null
    - status: fail
      note: the symbol does not appear correctly
    - status: pass
      note: null
```

---

### TC-043 — Leftover ink from a deleted symbol is treated as ordinary handwriting (REQ-142)

```yaml
id: TC-043
title: Leftover ink from a deleted symbol is treated as ordinary handwriting
traces_to:
  - REQ-142
  - REQ-040
steps:
  - Define a symbol and assign it definition content (confirm via the two-window
    spotlight). Erase the symbol's own name ink and ≝ marker by hand, leaving
    the content ink in place.
  - Lasso just that leftover content ink and press "(Re)Define Symbol".
  - Repeat step 1 for a second, separate symbol to get a second piece of
    leftover content ink. Lasso it together with a different, still-live
    symbol's ≝ marker and some fresh ink, and press "Assign Definition".
expected:
  - Step 2 creates a brand-new symbol from the leftover ink — no refusal.
  - Step 3 accepts the leftover ink as part of the live symbol's new definition
    content — neither refused nor silently dropped.
last_result:
  date: 2026-08-05
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-044 — "Repair Terms" fixes tap detection after a hand-relocated definition

```yaml
id: TC-044
title: "Repair Terms" fixes tap detection after a hand-relocated definition
traces_to:
  - REQ-160
  - REQ-161
steps:
  - Define a term and assign it a definition, then finger-tap the term to
    confirm the spotlight appears.
  - By hand (native lasso, outside the plugin), move the definition's ink
    to a different spot, then finger-tap the term again.
  - Press "Repair Terms" in the sidebar.
  - Finger-tap the term again, then finger-tap the definition's old,
    now-empty spot.
expected:
  - Step 1's tap shows the spotlight correctly.
  - Step 2's tap does not show the definition window (only the term's own
    ink, if anything) — the plugin hasn't caught up with the move yet.
  - Step 3 shows a message confirming the recheck completed.
  - Step 4's first tap shows the spotlight correctly, including the
    definition at its new location. The second tap (old, empty spot)
    does nothing.
last_result:
  date: null
  checks:
    - status: unverified
      note: null
    - status: unverified
      note: null
    - status: unverified
      note: null
    - status: unverified
      note: null
```
