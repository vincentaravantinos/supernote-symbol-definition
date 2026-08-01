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
  - A copy of the definition's ink appears centered on the page,
    underlined (no ≝ marker).
  - After dragging it into place, it stays underlined at its new position.
last_result:
  date: 2026-08-01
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
  - Tap elsewhere on that page (a settled tap that misses any reference).
expected:
  - Arrival on the definition's page is followed by a temporary light-grey
    outline, visible without any further action.
  - After the next tap on that page, the highlight is gone (swept).
last_result:
  date: 2026-07-31
  checks:
    - status: fail
      note: it navigated but the frame didn't show. Then I swiped page and tried again
        and it worked. See B-044.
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
  date: 2026-07-30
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
  date: 2026-07-30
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
title: Automatic on-page orphan warning (tap-triggered)
traces_to:
  - REQ-050
  - REQ-051
  - REQ-052
steps:
  - Define a symbol, use it as a reference on another page.
  - Erase the definition ink by hand (do not use Define/Rename Symbol).
  - Navigate to the reference's page via swipe only — do not tap yet.
  - Settle a single finger tap on the page (missing the reference ink).
  - Re-trigger the same tap again.
expected:
  - No warning appears after the swipe alone (step 3).
  - After the settled tap (step 4), a ⚠ marker appears next to the orphaned
    reference.
  - Repeating the tap (step 5) does not add a second ⚠ marker.
last_result:
  date: 2026-07-30
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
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
  date: 2026-07-30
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
  date: 2026-07-30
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
    - status: fail
      note: it shows only '+3 more group(s)', would be ok if we were at the end of the
        page but we don't even reach that.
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
title: Survives its definition relocating to a different page, by any means
traces_to: [REQ-092, REQ-093]
steps:
  - >-
    Define a symbol on some page, and use it as a reference on a later
    page.
  - >-
    Insert or delete a page anywhere before the definition's page (e.g.
    via the device's own page-management UI, not the plugin).
  - >-
    Press "Use Defined Symbol" and "Go to definition" on the reference.
  - >-
    Separately (fresh setup, or continuing on the same note): cut the
    definition's ink (device cut, not the plugin) and paste it onto a
    different page than it was on. Repeat the "Use Defined Symbol" /
    "Go to definition" check from the previous step.
expected:
  - >-
    After the page insert/delete: the symbol is still listed, and the
    reference still navigates to the definition correctly.
  - >-
    After the cut-and-paste: the symbol is still listed, and the
    reference still navigates to the definition's new page correctly —
    a page-count-based check alone would miss this case (page count is
    unchanged), so this specifically verifies the fix isn't keyed only
    to page insert/delete (BUGS/B-013.md).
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
traces_to: [REQ-050, REQ-052]
steps:
  - >-
    Insert several references (3+) to the same symbol on one page, each
    via a separate "Use Defined Symbol" press (not copy/paste).
  - >-
    Erase the definition by hand.
  - >-
    Settle a single finger tap on the page (missing all references).
expected:
  - >-
    Every reference instance gets its own ⚠ marker, positioned next to
    that specific instance's own ink — not one combined marker for the
    whole symbol. (B-034: previously all references to the same symbol
    shared a single marker spanning all of them.)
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
traces_to: "B-036 (no REQ — pure hardware/robustness detail, not plugin behavior)"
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
    so it hits the "Busy — please wait." guard, then pen-tap OK.
expected:
  - >-
    Step 1's message (orphans-present report) displays correctly in the
    plugin's own view (not a native dialog); pen-tapping OK leaves no
    stray ink stroke on the page underneath.
  - >-
    Step 2's message (no-orphans report) displays correctly in the
    plugin's own view; pen-tapping OK leaves no stray ink stroke.
  - >-
    Step 3's message ("Busy — please wait.") displays correctly in the
    plugin's own view; pen-tapping OK leaves no stray ink stroke.
last_result:
  date: null
  checks: null
```

---

### TC-018 — Find Usages: basic report

```yaml
id: TC-018
title: Find Usages generates a report of all of a symbol's usages
traces_to:
  - REQ-070
  - REQ-072
  - REQ-073
  - REQ-074
steps:
  - Pick a symbol with a handful of references on other pages.
  - Lasso its definition, including the ≝ marker.
  - Press "Find Usages".
expected:
  - A report page is appended at the end of the note, starting with a
    small ink preview of the symbol's own definition.
  - Each usage is listed as one tappable entry labeled with its page
    number.
  - Tapping an entry navigates to that reference's page.
last_result:
  date: null
  checks: null
```

---

### TC-019 — Find Usages: symbol with no usages

```yaml
id: TC-019
title: Find Usages on a symbol with zero references
traces_to:
  - REQ-076
steps:
  - Define a symbol and do not insert any references to it.
  - Lasso its definition, including the ≝ marker.
  - Press "Find Usages".
expected:
  - The result message says "No usages found for this symbol." instead
    of showing an empty report page.
last_result:
  date: null
  checks: null
```

---

### TC-020 — Find Usages: repeat use replaces the previous usages report only

```yaml
id: TC-020
title: Repeat "Find Usages" replaces its own report page, independent of the orphan report
traces_to:
  - REQ-075
steps:
  - Run "Find Usages" on one symbol with at least one usage.
  - Run "Find Usages" again on a different symbol with at least one
    usage.
  - If the note has any orphaned references, also run "Generate Orphan
    Report" before and after the two steps above.
expected:
  - Only one usages-report page exists at a time — the second run
    replaces the first symbol's report rather than leaving both.
  - The orphan report's own page (if any) is unaffected by either
    "Find Usages" run.
last_result:
  date: null
  checks: null
```

---

### TC-021 — Find Usages: page-cap when too many usages

```yaml
id: TC-021
title: Find Usages caps its report when usages don't fit on one page
traces_to:
  - REQ-077
steps:
  - Create enough references to one symbol that they cannot all fit
    legibly on one report page.
  - Lasso its definition, including the ≝ marker.
  - Press "Find Usages".
expected:
  - The report shows as many usages as fit, then ends with a "+N more
    usage(s) — not shown" note instead of overflowing onto a second
    page.
last_result:
  date: null
  checks: null
```

---

### TC-022 — Redefine updates a cross-page copy-pasted duplicate reference (B-046)

```yaml
id: TC-022
title: Redefine updates a cross-page copy-pasted duplicate reference (B-046)
traces_to:
  - REQ-044
steps:
  - Define a symbol and insert one reference to it via "Use Defined
    Symbol".
  - Copy that reference's ink (device copy/paste, not the plugin) and
    paste it onto a different page than the original.
  - Immediately redefine the symbol (before performing any other
    plugin operation).
expected:
  - Both the original reference and the cross-page pasted duplicate
    show the new definition's ink — neither is left showing the old
    shape.
last_result:
  date: null
  checks: null
```

---

### TC-023 — Find Usages counts a cross-page copy-pasted duplicate reference (B-047)

```yaml
id: TC-023
title: Find Usages counts a cross-page copy-pasted duplicate reference (B-047)
traces_to:
  - REQ-070
steps:
  - Define a symbol and insert one reference to it via "Use Defined
    Symbol".
  - Copy that reference's ink (device copy/paste, not the plugin) and
    paste it onto a different page than the original.
  - Immediately press "Find Usages" on that symbol (before performing
    any other plugin operation).
expected:
  - The report lists both the original reference and the cross-page
    pasted duplicate — not just the original.
last_result:
  date: null
  checks: null
```

---

### TC-024 — Redefine refuses a duplicated definition instead of corrupting it (B-048)

```yaml
id: TC-024
title: Redefine refuses a duplicated definition instead of corrupting it (B-048)
traces_to:
  - REQ-048
steps:
  - Define a symbol.
  - Copy its ink (strokes + ≝ marker) and paste a duplicate — try
    both a same-page paste and a different-page paste as separate
    cases.
  - Lasso one of the two copies (either one) together with new ink and
    press "Define/Rename Symbol".
expected:
  - The operation is refused with a message naming more than one
    definition was found, listing the pages — neither copy's ink is
    touched.
  - After deleting one of the two copies by hand, redefining again
    (same steps) succeeds normally against the one remaining copy.
last_result:
  date: null
  checks: null
```

---

### TC-025 — Find Usages refuses a duplicated definition (B-048)

```yaml
id: TC-025
title: Find Usages refuses a duplicated definition (B-048)
traces_to:
  - REQ-078
steps:
  - Define a symbol.
  - Copy its ink (strokes + ≝ marker) and paste a duplicate — try
    both a same-page paste and a different-page paste as separate
    cases.
  - Lasso either copy's marker and press "Find Usages".
expected:
  - The operation is refused with a message naming more than one
    definition was found, listing the pages — no report is generated.
  - After deleting one of the two copies by hand, "Find Usages" (same
    steps) succeeds normally against the one remaining copy.
last_result:
  date: null
  checks: null
```

---

### TC-026 — Recover an orphaned symbol from one of its own references (CR-004)

```yaml
id: TC-026
title: Recover an orphaned symbol from one of its own references (CR-004)
traces_to:
  - REQ-096
  - REQ-097
  - REQ-098
  - REQ-099
steps:
  - Define a symbol and insert at least two references to it on
    different pages.
  - Erase the definition by hand so the references become orphaned
    (⚠ appears on each, e.g. after a settled tap on each page).
  - Lasso one of the orphaned references and press "Define/Rename
    Symbol".
  - Tap "Create definition" on the confirmation prompt.
expected:
  - The prompt shown before anything is created reads "This action
    will create a new definition of that symbol next to this
    reference."
  - A new definition (ink copy of the lassoed reference + ≝ marker +
    underline) appears centered on the page.
  - Every reference to that symbol, including the one used as the
    source, no longer shows a ⚠ marker.
last_result:
  date: null
  checks: null
```

---

### TC-027 — Cancelling orphan recovery leaves everything unchanged (CR-004)

```yaml
id: TC-027
title: Cancelling orphan recovery leaves everything unchanged (CR-004)
traces_to:
  - REQ-096
steps:
  - Same setup as TC-026 (an orphaned reference with its ⚠ marker
    showing).
  - Lasso the orphaned reference and press "Define/Rename Symbol".
  - Tap "Cancel" on the confirmation prompt instead of "Create
    definition".
expected:
  - No new definition is created; the reference still shows its ⚠
    marker, unchanged.
last_result:
  date: null
  checks: null
```

---

### TC-028 — Define/Rename Symbol on a live (non-orphaned) reference (CR-004)

```yaml
id: TC-028
title: Define/Rename Symbol on a live (non-orphaned) reference (CR-004)
traces_to:
  - REQ-095
steps:
  - Define a symbol and insert a reference to it (definition intact,
    not orphaned).
  - Lasso that reference (not the definition) and press "Define/Rename
    Symbol".
expected:
  - The message reads "This is a reference, not a definition — tap it
    with your finger to jump to its definition instead." — nothing is
    created or changed.
last_result:
  date: null
  checks: null
```

---

### TC-029 — Define/Rename Symbol on orphaned references to two different symbols (CR-004)

```yaml
id: TC-029
title: Define/Rename Symbol on orphaned references to two different symbols (CR-004)
traces_to:
  - REQ-094
steps:
  - Create two separate orphaned symbols (each with at least one
    orphaned reference).
  - Lasso one orphaned reference from each of the two symbols together
    in a single selection, then press "Define/Rename Symbol".
expected:
  - The operation is refused with a message asking the user to select
    references to only one symbol at a time — nothing is created or
    changed.
last_result:
  date: null
  checks: null
```

---

### TC-030 — Recovers a copied note's symbols on first plugin operation (REQ-100)

```yaml
id: TC-030
title: Recovers a copied note's symbols on first plugin operation (REQ-100)
traces_to:
  - REQ-100
steps:
  - In a note, define at least one symbol and use it as a reference on
    another page.
  - Outside the plugin (e.g. via the device's file manager), duplicate
    the note file to a new file.
  - Open the new (copied) note and press "Use Defined Symbol".
expected:
  - A message reports that the symbol table was missing and has been
    rebuilt, naming the number of symbols recovered.
  - The picker lists the same symbol(s) as the original note.
  - "Go to definition" on the copied reference navigates to the correct
    definition page inside the copy.
  - Editing the copy (e.g. redefining the symbol) does not change the
    original note's definition or references.
last_result:
  date: null
  checks: null
```
