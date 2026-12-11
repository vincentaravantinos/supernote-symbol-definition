# Test Cases

Grouped to mirror SPEC.md's own conceptual order — each group moves from
a single-instance baseline to multi-instance/edge cases to stress tests,
rather than the chronological order features were originally built in.

---

## Group 1: Define, reference, and navigate (the core loop)

### TC-001 — Define a new term

```yaml
id: TC-001
title: Define a new term
traces_to:
  - REQ-010
  - REQ-011
  - REQ-012
  - REQ-013
  - REQ-109
steps:
  - On a blank page, write a short term (a few connected strokes).
  - do: Lasso it and press "Term Operations".
    expect:
      - The ink has a ≝ marker at its right edge, vertically centered.
      - The ink is underlined.
  - do: Finger-tap the term's own ink directly.
    expect: Tapping it shows the spotlight immediately, with no navigation and no
      delay.
  - do: Press "Terms" in the toolbar.
    expect: The term appears in the "Terms" picker with a preview matching what you
      wrote.
last_result:
  date: 2026-12-08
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

### TC-002 — Define refuses non-stroke-only and mixed selections

```yaml
id: TC-002
title: Define refuses non-stroke-only and mixed selections
traces_to:
  - REQ-091
  - REQ-140
  - REQ-141
steps:
  - do: Lasso a selection containing only a non-stroke element (e.g. a text box), no
      handwritten strokes at all. Press "Term Operations".
    expect: Refused with a message asking to lasso handwriting instead — nothing is
      defined.
  - do: Lasso a selection containing handwritten strokes plus a non-stroke element
      together. Press "Term Operations".
    expect: Refused outright with a message explaining the mix — nothing is defined,
      the strokes are not used on their own.
last_result:
  date: null
  checks: null
```

---

### TC-003 — Use a term (insert a reference)

```yaml
id: TC-003
title: Use a term (insert a reference)
traces_to:
  - REQ-020
  - REQ-021
  - REQ-022
  - CR-041 (no REQ — underline width is a visual/implementation detail, not
    user-facing plugin behavior)
  - B-073 (no REQ — same reason as CR-041 above; a narrow term specifically is
    what exposed the underline-width regression)
steps:
  - Define a very narrow term (e.g. a single short symbol or character) as well
    as a normal-width one, on a different page.
  - do: Press "Terms", pick the narrow term from the picker.
    expect:
      - A copy of the term's own ink appears at a fixed insertion point.
      - The inserted copy is underlined, with no ≝ marker.
  - do: Lasso-drag the inserted copy into place.
    expect: After dragging it into place, it stays underlined at its new position.
  - do: Hand-erase the inserted reference's visible ink completely.
    expect: Erasing leaves nothing behind — no stray marks, no leftover elements at
      that spot.
  - do: Repeat steps 2–3 for the normal-width term.
    expect: The underline visibly extends a little past the ink's own edge, not
      tight against it — for the narrow term (step 2) just as much as the
      normal-width one (step 5).
last_result:
  date: 2026-12-08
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

### TC-004 — Go to a term via tap

```yaml
id: TC-004
title: Go to a term via tap
traces_to:
  - REQ-030
  - REQ-032
  - REQ-033
steps:
  - From a page with a reference, finger-tap the reference's underlined ink.
  - do: Observe arrival on the term's page.
    expect: Arrival on the term's page is followed by a temporary spotlight — the
      rest of the screen dims, leaving only the term's own area clear with a
      thin outline — visible without any further action.
  - do: Tap anywhere on the screen.
    expect: That tap dismisses the spotlight instead of reaching the note underneath
      (e.g. it doesn't turn the page, select ink, or leave a mark) — the note
      becomes interactable again immediately after.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-005 — A lingering spotlight blocks everything until dismissed

```yaml
id: TC-005
title: A lingering spotlight blocks everything until dismissed
traces_to:
  - REQ-034
steps:
  - From a page with a reference, finger-tap the reference to trigger the
    spotlight.
  - do: Without tapping to dismiss it, press a sidebar or lasso-toolbar button (e.g.
      "Terms").
    expect: The button press does nothing — no picker, no message, no "Busy — please
      wait." — the spotlight is still showing.
  - do: Tap anywhere to dismiss the spotlight, then press the same button again.
    expect: The tap dismisses the spotlight; the button press right after it
      proceeds normally.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

## Group 2: A term or definition moved by hand stays correct

### TC-006 — Direct tap on a term stays correct after it moves by hand

```yaml
id: TC-006
title: Direct tap on a term stays correct after it moves by hand
traces_to:
  - REQ-109
  - REQ-093
steps:
  - Define a term, finger-tap its own ink to confirm the spotlight works.
  - Cut the term's own ink by hand and paste it onto a different page (not via
    any plugin button).
  - Trigger a scan by performing any plugin operation unrelated to this term
    (e.g. define a different term elsewhere, or press "Terms" → "Find orphans").
  - do: Finger-tap the term's ink at its new position, then finger-tap its former
      position.
    expect:
      - The first tap (new position) shows the spotlight correctly.
      - The second tap (former, now-empty position) does nothing.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-007 — "Repair Terms" forces the same correction on demand

```yaml
id: TC-007
title: '"Repair Terms" forces the same correction on demand'
traces_to:
  - REQ-160
  - REQ-161
steps:
  - do: Define a term and assign it a definition, then finger-tap the term to
      confirm the spotlight appears.
    expect: The tap shows the spotlight correctly.
  - By hand (native lasso, outside the plugin), move the definition's ink to a
    different spot.
  - do: Press "Repair Terms" in the sidebar.
    expect: Shows a message confirming the recheck completed.
  - do: Finger-tap the term again, then finger-tap the definition's old, now-empty
      spot.
    expect:
      - The first tap shows the spotlight correctly, including the definition at
        its new location. (Whether this already worked before step 3 too isn't
        something to check here — the plugin catching up on its own sooner is
        fine, not a failure.)
      - The second tap (old, empty spot) does nothing.
last_result:
  date: 2026-12-08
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

## Group 3: Redefining a term

### TC-008 — Redefine via erase-first workflow

```yaml
id: TC-008
title: Redefine via erase-first workflow
traces_to:
  - REQ-040
  - REQ-041
  - REQ-044
  - REQ-045
  - REQ-046
  - REQ-109
  - REQ-020
steps:
  - Pick a term with at least one reference on another page.
  - On the term's own page, erase the old ink by hand, leaving only the ≝ marker.
  - Write new ink in its place, not touching the ≝ marker.
  - do: Lasso the new ink together with the ≝ marker, press "Term Operations",
      choose "Redefine term".
    expect:
      - The term now shows the new ink.
      - The ≝ marker and underline are both repositioned/resized to match the
        new ink — no leftover old-sized underline.
  - do: Finger-tap the term's own new ink directly.
    expect: Tapping it shows the spotlight immediately on the new ink, not silently
      doing nothing.
  - do: Visit the reference's page.
    expect: The reference on the other page also now shows the new ink, underlined
      to match its new size.
  - do: Press "Terms".
    expect: The term's preview shows the new ink only — no ≝ marker, no old ink.
last_result:
  date: 2026-12-10
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
    - status: fail
      note: it does show the ≝ marker
```

---

### TC-009 — Redefine via extend workflow (old ink kept, new ink added)

```yaml
id: TC-009
title: Redefine via extend workflow (old ink kept, new ink added)
traces_to:
  - REQ-040
  - REQ-042
  - REQ-020
steps:
  - Pick a term with at least one reference on another page. On its own page,
    write additional new ink near (not erasing) the old ink, not touching the
    ≝ marker.
  - do: Lasso the old ink, the ≝ marker, and the new ink all together, press "Term
      Operations", choose "Redefine term".
    expect:
      - The term now shows both the old ink and the new ink together (nothing
        deleted) as its updated ink.
      - The marker and underline are resized to match the combined ink.
      - The reference on the other page shows the same combined ink.
  - do: Press "Terms".
    expect: The term's preview shows the old and the new ink, every stroke,
      and no ≝ marker.
  - Close the list. Write more new ink on the other side of the term, not
    touching the ≝ marker.
  - Lasso the term's ink, the ≝ marker, and the new ink together, press "Term
    Operations", choose "Redefine term".
  - do: Press "Terms".
    expect: The preview again shows all of the term's ink, every stroke, and no
      ≝ marker.
last_result:
  date: null
  checks: null
```

---

### TC-010 — Redefine refuses a selection spanning two terms

```yaml
id: TC-010
title: Redefine refuses a selection spanning two terms
traces_to:
  - REQ-118
steps:
  - Define two separate terms, A and B, on the same page.
  - Lasso a selection that includes ink/marker from both A and B (e.g. a
    rectangle spanning both).
  - do: Press "Term Operations".
    expect:
      - The operation is refused with a message asking to lasso one term at a
        time — neither A nor B is modified.
      - Re-lassoing just A's marker with some new ink, pressing "Term
        Operations" and choosing "Redefine term" redefines A normally,
        unaffected by the earlier refusal.
last_result:
  date: null
  checks: null
```

---

### TC-011 — Working indicator reflects every slow step during redefine

```yaml
id: TC-011
title: Working indicator reflects every slow step during redefine
traces_to:
  - REQ-104
steps:
  - Define a term and use it as a reference on several (5+) different pages.
  - Redefine that term (new ink with its ≝ marker, "Term Operations", "Redefine
    term").
  - do: Watch the "Working…" indicator for the whole operation, start to finish.
    expect: The indicator's text changes more than once as the operation progresses
      — first reflecting the initial scan ("Scanning page N of M…"), then the
      per-page reference rebuild ("Updating references (page N of K)…") — not
      just the scan followed by a long stretch of unchanging text.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
```

---

## Group 4: Assigning a definition (separate from the term's own ink)

### TC-012 — Assign a definition (fresh)

```yaml
id: TC-012
title: Assign a definition (fresh)
traces_to:
  - REQ-105
  - REQ-106
steps:
  - Define a term on some page.
  - Elsewhere on the same page, write fresh ink meant to become its definition.
  - do: Lasso that new ink together with the term's ≝ marker, press "Term
      Operations", choose "Assign definition".
    expect: No refusal — the new ink becomes the term's definition.
  - do: Tap the term's own ink.
    expect: Tapping the term shows a two-window spotlight — one around its own ink,
      one around the newly assigned definition.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-013 — Reassigning replaces previous content; reselected ink is kept

```yaml
id: TC-013
title: Reassigning replaces previous content; reselected ink is kept
traces_to:
  - REQ-106
  - REQ-115
steps:
  - With a term that already has a definition assigned (previous case), write
    additional new ink near the existing definition.
  - Lasso the term's marker, the existing definition ink, and the new ink all
    together, press "Term Operations", choose "Assign definition".
  - do: Tap the term.
    expect:
      - The new definition includes both the reselected old ink and the new ink
        — nothing discarded.
      - The spotlight's definition window covers the combined ink.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-014 — Assign refuses a selection spanning two terms

```yaml
id: TC-014
title: Assign refuses a selection spanning two terms
traces_to:
  - REQ-111
steps:
  - Define two terms, A and B, on the same page.
  - Lasso a selection that includes both A's and B's ≝ markers.
  - do: Press "Term Operations".
    expect: Refused with a message asking to lasso one term at a time. Neither
      term's definition changes.
last_result:
  date: null
  checks: null
```

---

### TC-015 — Assign refuses an empty selection with no existing definition

```yaml
id: TC-015
title: A term's marker alone, with no definition, opens its usages directly
traces_to:
  - REQ-360
  - REQ-410
steps:
  - Pick a term with no definition assigned and at least one reference.
  - Lasso just its ≝ marker.
  - do: Press "Term Operations".
    expect: The term's usages list opens straight away — no choice pop-up.
last_result:
  date: null
  checks: null
```

---

### TC-016 — Unassigning a definition confirms first and preserves the ink

```yaml
id: TC-016
title: Detaching a definition keeps its ink as ordinary writing, without asking
traces_to:
  - REQ-440
  - REQ-119
steps:
  - Pick a term with a definition assigned.
  - do: Lasso just its ≝ marker (leaving out the definition ink), press "Term
      Operations".
    expect: A pop-up offers "Detach definition" and "Find usages".
  - do: Choose "Detach definition".
    expect: No confirmation is asked.
  - do: Tap the term.
    expect: Only the term's own window shows — no definition window.
  - do: Lasso the former definition ink, press "Term Operations".
    expect: It is defined as a new term — the ink was still on the page as ordinary
      writing.
last_result:
  date: 2026-12-08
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

### TC-017 — Assign refuses on a duplicated term

```yaml
id: TC-017
title: Assign refuses on a duplicated term
traces_to:
  - REQ-113
steps:
  - Pick a defined term. Lasso its own ink together with its ≝ marker, copy it,
    and paste the copy elsewhere (same or different page) — two physical copies
    now share one identity.
  - Lasso either copy's ≝ marker together with some fresh ink.
  - do: Press "Term Operations", choose "Assign definition".
    expect: Refused with "This term has more than one physical copy (pages …) —
      delete all but one before assigning a definition." No definition is
      assigned.
last_result:
  date: null
  checks: null
```

---

### TC-018 — Redefining a term's own ink does not remove its assigned definition

```yaml
id: TC-018
title: Redefining a term's own ink does not remove its assigned definition
traces_to:
  - REQ-107
  - REQ-117
steps:
  - Pick a term with a definition assigned.
  - do: Redefine the term's own ink (erase-first or extend workflow) without
      touching the definition ink.
    expect: After the first redefine, the definition is unaffected (spotlight still
      shows both windows, definition unchanged).
  - do: Redefine it again, this time deliberately sweeping the definition ink into
      the redefine selection along with the marker and new ink.
    expect: After the second redefine, the definition ink swept into the selection
      is left untouched as the term's definition — it does not become part of
      the new name ink.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-019 — Spotlight shows both windows via reference tap, direct tap, and the no-definition case

```yaml
id: TC-019
title: Spotlight shows both windows via reference tap, direct tap, and the
  no-definition case
traces_to:
  - REQ-108
  - REQ-109
  - REQ-110
steps:
  - do: Pick a term with a definition assigned, referenced on another page.
      Finger-tap the reference.
    expect: Navigates to the term's page; the spotlight shows two separate clear
      windows — one around the name ink, one around the definition — not merged
      into one area.
  - do: Return to the term's own page and finger-tap its own ink directly.
    expect: Shows the spotlight immediately, without navigating anywhere, with the
      same two windows as step 1.
  - do: Tap a different term's own ink — one with no definition assigned.
    expect: Shows only the single name-rect window, no second empty window.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

## Group 5: Orphaned references

### TC-020 — Tapping an orphaned reference marks it and explains why

```yaml
id: TC-020
title: Tapping an orphaned reference marks it and explains why
traces_to:
  - REQ-050
  - REQ-051
  - REQ-052
  - REQ-053
  - REQ-054
steps:
  - Define a term, insert 3+ references to it (each via a separate "New Term
    Reference" press), at least two of them on the same page.
  - Erase the term's own ink by hand (not via any plugin button) — every
    reference becomes orphaned.
  - do: Navigate to one reference's page via swipe only, then tap somewhere that
      misses that reference's own ink.
    expect: No marker appears after the swipe or the miss-tap.
  - do: Finger-tap directly on that reference's own ink.
    expect:
      - The tap navigates to the term's old page and shows a message explaining
        the term no longer exists and that this is where it used to be.
      - After dismissing the message, that reference now shows a ⚠ marker.
  - do: Tap the same reference again.
    expect:
      - The second, not-yet-tapped reference does not show a marker as a side
        effect of step 4.
      - Repeating the tap on the same reference does not add a second ⚠ marker.
  - do: Finger-tap a second, different reference to the same term.
    expect: Marks that second reference independently, with its own ⚠ marker.
last_result:
  date: null
  checks: null
```

---

### TC-021 — A tap intercepted by other UI is handled honestly either way

```yaml
id: TC-021
title: A tap intercepted by other UI is handled honestly either way
traces_to:
  - REQ-120
  - REQ-121
known_limitation: Neither outcome can be triggered on demand — watch for it
  opportunistically during normal use rather than trying to force it.
steps:
  - do: During normal use, if a tap on a valid reference happens to also hit some
      other native UI and switches away from the note (e.g. it opens Settings)
      before landing on the term's page can be confirmed, check what happened to
      that reference once you return.
    expect:
      - If the term's existence couldn't be confirmed either way, nothing
        observable happened — no orphan marker, no message.
      - If the term was confirmed gone despite the interception, the "no longer
        exists" message appeared without claiming where you were taken (since
        that isn't known to be true), and the reference was still marked
        orphaned.
last_result:
  date: null
  checks: null
```

---

### TC-022 — Tapping a reference repairs it live when its definition has moved

```yaml
id: TC-022
title: Tapping a reference repairs it live when its definition has moved,
  instead of reporting it gone
traces_to:
  - REQ-130
  - REQ-131
  - REQ-132
  - REQ-133
  - REQ-053
  - REQ-101
  - REQ-102
steps:
  - Define a term, use it as a reference on a different page, then erase the
    term's ink by hand so the reference becomes orphaned.
  - Lasso the orphaned reference and press "Term Operations" to recreate the
    term from it.
  - Cut the newly created term's ink and paste it onto a different page (not via
    any plugin button).
  - do: Finger-tap the reference (without pressing any plugin button in between).
    expect: After the first tap, a brief "Working…" indicator appears, then a
      message says the term has moved and the reference has been repaired,
      asking to tap again, instead of "no longer exists" — and no orphan marker
      is added.
  - do: Finger-tap the same reference again.
    expect: After the second tap, navigation goes straight to the term's new page
      and shows the spotlight normally.
  - do: Regression check A — tap a different reference whose term is still exactly
      where expected.
    expect: Regression check A navigates promptly, with only a brief "Working…"
      flash, same as any other reference.
  - do: Regression check B — tap a reference whose term was erased by hand (not
      moved, genuinely gone).
    expect: Regression check B still shows the existing "no longer exists" message
      and orphan marker, unchanged.
last_result:
  date: null
  checks: null
```

---

### TC-023 — Recover an orphaned term from one of its own references

```yaml
id: TC-023
title: Recover an orphaned term from one of its own references
traces_to:
  - REQ-094
  - REQ-095
  - REQ-096
  - REQ-097
  - REQ-098
  - REQ-099
  - REQ-340
  - REQ-109
steps:
  - Define two terms, A and B, each referenced on at least one other page; erase
    both by hand so all their references become orphaned (leave at least one
    reference to each untapped).
  - do: Lasso a selection containing orphaned references to both A and B together,
      press "Term Operations".
    expect: Refused with a message asking to select references to only one term at a
      time — nothing created.
  - do: Lasso a reference to a term that still has a live definition (not actually
      orphaned) and press "Term Operations".
    expect: Creates/changes nothing — the user is told this is a reference, not
      something "Term Operations" can act on directly, and pointed at tapping it
      to jump to the term instead.
  - do: Lasso a single orphaned reference to A and press "Term Operations"; decline
      the confirmation dialog.
    expect: Nothing changes.
  - do: Repeat step 4 on the same reference, this time confirm.
    expect: A new term is created from a copy of the lassoed reference's own ink,
      centered on the page — no new ink needed from the user.
  - do: Finger-tap A's own newly recreated ink directly.
    expect: Shows the spotlight immediately on the recreated ink, not silently doing
      nothing.
  - do: Check A's other reference(s) elsewhere in the note, including any already
      ⚠-marked and any not yet tapped.
    expect: Every reference to A — including the one used as the recovery source,
      and any others (already ⚠-marked or not) — stops being orphaned; existing
      ⚠ markers are removed.
  - do: Finger-tap each reference to A, on every page, including the one used in
      step 5.
    expect: Every tap goes to A's recreated ink, on its page.
last_result:
  date: null
  checks: null
```

---

### TC-024 — Orphan recovery does not carry over previously assigned definition

```yaml
id: TC-024
title: Orphan recovery does not carry over previously assigned definition
traces_to:
  - REQ-114
steps:
  - Define a term with a definition assigned on one page (confirm via the
    two-window spotlight), then use it as a reference on a different page.
  - Erase the term's own ink and ≝ marker by hand on its page, leaving the
    definition ink untouched — the reference becomes orphaned.
  - do: Lasso the orphaned reference and press "Term Operations", confirm the
      recovery prompt — this recreates the term on the reference's page, a
      different page than the old definition.
    expect: The term's own ink is recreated and the reference stops being orphaned.
  - Cut the newly recovered term's ink and paste it onto the same page as the
    old, untouched definition ink.
  - do: Tap the reference.
    expect: After navigating to the recovered (and relocated) term, only the single
      name-rect spotlight shows — the old definition is not carried over, even
      though it now shares a page with the recovered term.
last_result:
  date: null
  checks: null
```

---

## Group 6: Reports — Find Orphans / Find Usages

### TC-025 — Find Orphans shows a navigable list of orphaned references

```yaml
id: TC-025
title: Find Orphans shows a navigable list of orphaned references
traces_to:
  - REQ-031
  - REQ-060
  - REQ-061
  - REQ-063
  - REQ-210
  - REQ-064
  - REQ-300
  - REQ-065
  - REQ-104
steps:
  - Create at least two orphaned references to the same term on one page, and at
    least one orphaned reference to a different term on another page — all on
    pages you are not currently viewing.
  - do: Press "Terms" → "Find orphans" and watch the "Working…" indicator
      throughout.
    expect: '"Working…" appears immediately and names its progress (e.g. "Marking
      orphan N of M on page X of Y").'
  - do: Look at the list that appears.
    expect:
      - "A pop-up list appears, grouped by term: each group starts with a grey
        header showing that term's ink preview (or \"Deleted term\") and its
        number of references."
      - Each orphaned reference is its own entry labeled "p. N", showing the
        reference together with what is written to its left and right.
      - No new page is added to the note.
  - do: Tap one entry.
    expect: Closes the list and opens the page containing that reference.
  - do: Visit the page of another orphan from step 1.
    expect: Shows the ⚠ marker already placed next to the orphaned reference,
      without tapping it.
last_result:
  date: null
  checks: null
```

---

### TC-026 — Find Orphans with no orphans says so

```yaml
id: TC-026
title: Find Orphans with no orphans says so
traces_to:
- REQ-270
verification:
  methods:
  - method: test
    manual: TC-025
  - method: test
    automated:
    - test/actions/result-lists.test.ts — no orphans gives an empty list
    - test/actions/results-view.test.tsx — empty orphan list says so
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: result lists'
  argument: The list view is shown manually on this path (TC-025); the empty result
    and its text are decided in JS and tested automatically.
```

---

### TC-027 — A result list reopens quickly, shows its age, refreshes and closes

```yaml
id: TC-027
title: A result list reopens quickly, shows its age, refreshes and closes
traces_to:
  - REQ-240
  - REQ-250
  - REQ-260
  - REQ-220
steps:
  - In a note with orphaned references, press "Terms" → "Find orphans", then
    Close.
  - do: Wait a few minutes, then press "Terms" → "Find orphans" again.
    expect: Shows the list within about a second, with an "Updated … ago" line
      matching roughly how long ago step 1 ran.
  - do: Press Refresh.
    expect: Shows "Working…", then the list again with "Updated just now".
  - do: Press Close.
    expect: Closes the list and leaves you on the page you were on.
last_result:
  date: null
  checks: null
```

---

### TC-028 — Find Usages opens its list from a lassoed term, and an entry navigates

```yaml
id: TC-028
title: Find Usages opens its list from a lassoed term, and an entry navigates
traces_to:
  - REQ-070
  - REQ-031
  - REQ-072
  - REQ-210
  - REQ-065
steps:
  - Define a term and insert 3+ references to it across different pages.
  - do: Lasso the term's own ink (including its ≝ marker) and press "Term
      Operations".
    expect: A pop-up offers "Redefine (keep only selected strokes)" and "Find
      usages" (plus "Detach definition" if the term has a definition).
  - do: Choose "Find usages".
    expect: "\"Working…\" appears during the scan, then a pop-up list headed by the
      term's ink preview, with one entry per usage."
  - do: Tap one entry.
    expect: Closes the list and opens the page containing that reference.
last_result:
  date: 2026-12-09
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

---

### TC-029 — Find Usages with no usages, and after inserting a reference

```yaml
id: TC-029
title: Find Usages with no usages, and after inserting a reference
traces_to:
- REQ-076
- REQ-320
verification:
  methods:
  - method: test
    manual: TC-028
  - method: test
    automated:
    - test/actions/result-lists.test.ts — empty list; inserting a reference drops
      the saved list
    - test/actions/results-view.test.tsx — empty usages list says so
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: result lists'
  argument: The usages list opens manually in TC-028; its empty text and the rescan
    after an insert are JS decisions, tested automatically.
```

---

## Group 7: Copy-pasted duplicates

### TC-030 — Copy-pasting a reference is recognized as independent

```yaml
id: TC-030
title: Copy-pasting a reference is recognized as independent
traces_to:
  - REQ-023
  - REQ-024
steps:
  - Insert a reference via "Terms".
  - Copy and paste that reference's ink (device copy/paste, not the plugin) to
    create a second visual copy on the page.
  - Perform any other plugin operation (e.g. define a different term elsewhere)
    — this is what triggers recognition.
  - do: Erase the term, then generate an orphan report.
    expect: The report lists two independent orphaned references, not one — each
      with its own entry, not merged with the other's count or preview.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
```

---

### TC-031 — Redefining a term updates a disambiguated copy-paste independently

```yaml
id: TC-031
title: Redefining a term updates a disambiguated copy-paste independently
traces_to:
  - REQ-023
  - REQ-044
steps:
  - Continuing from the previous case (a term with a recognized, independent
    copy-pasted reference) — or set up fresh via TC-030's steps 1-3.
  - Redefine the term (erase-first or extend workflow).
  - do: Visit both the original reference's location and the pasted copy's location.
    expect:
      - The original reference shows the new ink, correctly underlined — it does
        not disappear or show only partial/old ink.
      - The pasted copy also shows the new ink, correctly underlined — it does
        not disappear or show only partial/old ink.
last_result:
  date: 2026-12-09
  checks:
    - status: fail
      note: one of the references does not show a link, only the strokes. Two other
        references (included the copy pasted ones) were renamed normally though.
    - status: pass
      note: null
```

---

## Group 8: Robustness — external changes, environment, UI chrome

### TC-032 — Persistence across restart

```yaml
id: TC-032
title: Persistence across restart
traces_to:
  - REQ-080
steps:
  - Define a term, use it as a reference.
  - Power off the device (or force-stop the note app/plugin host).
  - Power back on, reopen the note.
  - do: Press "Terms" and tap the reference to go to its term.
    expect:
      - The picker still lists the term.
      - Tapping the reference still navigates to the correct page.
last_result:
  date: null
  checks: null
```

---

### TC-033 — Survives a page insert/delete elsewhere in the note

```yaml
id: TC-033
title: Survives a page insert/delete elsewhere in the note
traces_to:
  - REQ-092
steps:
  - Define a term on some page, and use it as a reference on a later page. Tap
    that reference once (it shows the spotlight).
  - do: Insert a page between the term's page and the reference's page (the device's
      own page-management UI), go to the reference's new page, tap the
      reference.
    expect: It navigates to the term and shows the spotlight.
  - do: Delete that inserted page, go back to the reference's page, tap the
      reference.
    expect: It navigates to the term and shows the spotlight.
  - do: Press "Terms".
    expect: The term is still listed.
last_result:
  date: 2026-12-09
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: fail
      note: the term is listed but it has no preview
```

---

### TC-034 — Recovers when a term's page index ends up past the note's page count

```yaml
id: TC-034
title: Recovers when a term's page index ends up past the note's page count
traces_to:
  - REQ-080
steps:
  - Define a term on some page, with several other pages after it in the note.
  - Delete pages from the note such that the term's own page index would now be
    beyond the note's new total page count.
  - do: Press "Terms".
    expect: The term still appears in the picker with a working preview, and
      inserting a reference still succeeds — the plugin finds the term on its
      actual current page instead of reporting it missing.
last_result:
  date: null
  checks: null
```

---

### TC-035 — First use on a note with pre-existing tags but no plugin record

```yaml
id: TC-035
title: First use on a note with pre-existing tags but no plugin record
traces_to:
  - REQ-100
known_limitation: The recovered term's stroke-based preview may not render
  correctly in the picker — an accepted SDK-level limitation, not something to
  re-report.
steps:
  - Define a term and insert at least one reference to it in note A; confirm it
    works normally (picker shows it, tap navigates).
  - Duplicate note A's underlying `.note` file directly (device file manager /
    any copy method other than Supernote's own "duplicate note" feature) to
    produce note B containing the same tagged ink but no corresponding entry in
    the plugin's own storage.
  - do: Open note B and press "Terms" (or any other plugin operation).
    expect:
      - On the first operation, the plugin detects it has no record for note B,
        scans its content, finds the existing term(s) and reference(s), restores
        them, and tells the user how many terms were recovered — instead of
        treating the note as having no terms.
      - The reference in note B still navigates to the term normally afterward.
  - do: Perform a second plugin operation on note B.
    expect: The second operation does not repeat the "recovered N terms" message —
      the check only runs once per note.
last_result:
  date: null
  checks: null
```

---

### TC-036 — Term scoped to a single note

```yaml
id: TC-036
title: Term scoped to a single note
traces_to:
  - REQ-090
steps:
  - Define a term in note A.
  - do: Open a different note, B, and press "Terms".
    expect: The term defined in note A does not appear in note B's picker.
last_result:
  date: null
  checks: null
```

---

### TC-037 — Leftover ink from a deleted term is treated as ordinary handwriting

```yaml
id: TC-037
title: Leftover ink from a deleted term is treated as ordinary handwriting
traces_to:
  - REQ-142
  - REQ-040
steps:
  - Define a term and assign it a definition (confirm via the two-window
    spotlight). Erase the term's own name ink and ≝ marker by hand, leaving the
    definition ink in place.
  - do: Lasso just that leftover definition ink and press "Term Operations".
    expect: Creates a brand-new term from the leftover ink — no refusal.
  - do: Repeat step 1 for a second, separate term to get a second piece of leftover
      ink. Lasso it together with a different, still-live term's ≝ marker and
      some fresh ink, press "Term Operations" and choose "Assign definition".
    expect: Accepts the leftover ink as part of the live term's new definition —
      neither refused nor silently dropped.
last_result:
  date: null
  checks: null
```

---

### TC-038 — Result/busy messages display and dismiss cleanly, never leave the plugin stuck

```yaml
id: TC-038
title: Result/busy messages display and dismiss cleanly, never leave the plugin stuck
traces_to:
  - REQ-103
  - B-036 (no REQ — pure hardware/robustness detail, not plugin behavior)
  - B-057 (no REQ — view-lifecycle robustness/implementation detail, not plugin
    behavior)
  - B-045 (no REQ — same reason)
steps:
  - do: Press "Terms" → "Repair terms", then pen-tap the resulting message's OK
      button.
    expect: The message displays correctly in the plugin's own view (not a native
      dialog); pen-tapping OK leaves no stray ink stroke on the page underneath.
  - do: While one operation is still busy, press the other plugin button so it hits
      the "Busy — please wait." guard.
    expect: The notice displays correctly in the plugin's own view and disappears on
      its own after a short delay, without needing a tap.
  - Lasso a text-box-only selection and press "Term Operations" several times in
    quick succession (fast back-to-back, minimal pause between presses).
  - do: On a note with no defined terms, press "Terms" and Cancel, several times in
      quick succession.
    expect:
      - Every attempt in step 3 shows its result message fully rendered, with a
        visible OK button you can tap to dismiss it; every attempt in step 4
        opens the picker fully rendered, saying no terms are defined.
      - After each dismissal, drawing/note interaction works normally — never
        left stuck or unresponsive.
last_result:
  date: null
  checks: null
```

---

### TC-039 — An operation without permission asks for it, and is cancelled if not granted

```yaml
id: TC-039
title: An operation without permission asks for it, and is cancelled if not granted
traces_to:
  - REQ-170
  - REQ-180
steps:
  - In the device settings, remove all of the plugin's permissions.
  - do: Open a note that already has a defined term. Press "Terms".
    expect: Shows a permission dialog before anything else happens.
  - do: When the permission dialog appears, press Cancel.
    expect: Cancels the action — no message, nothing inserted — and the plugin's
      other buttons still respond normally afterward.
  - do: Press "Terms" again and confirm the permission dialog appears again.
    expect: Shows the permission dialog again rather than doing nothing.
last_result:
  date: null
  checks: null
```

### TC-040 — A permission granted in device settings works without restarting the plugin

```yaml
id: TC-040
title: A permission granted in device settings works without restarting the plugin
traces_to:
  - REQ-200
steps:
  - In the device settings, remove all of the plugin's permissions.
  - Open a note that already has a defined term. Press "Terms".
  - do: From the permission dialog, go to the device settings, grant all the
      plugin's permissions, then return to the note.
    expect: Returning to the note shows no message, and nothing was inserted.
  - do: Without restarting the plugin or the device, press "Terms" again and insert
      a reference to the term.
    expect: Inserts the reference normally, with no permission dialog.
last_result:
  date: null
  checks: null
```

---

### TC-041 — A recovered orphan leaves the orphan list

```yaml
id: TC-041
title: A recovered orphan leaves the orphan list
traces_to:
- REQ-310
verification:
  methods:
  - method: test
    manual: TC-027
  - method: test
    automated:
    - test/actions/result-lists.test.ts — recovering an orphaned term removes it
      from the saved list
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: result lists'
  argument: Reopening a saved list is shown manually (TC-027); removing the recovered
    term from it is a JS decision, tested automatically.
```

---

### TC-042 — Redefining a term updates its usages list

```yaml
id: TC-042
title: Redefining a term updates its usages list
traces_to:
- REQ-330
verification:
  methods:
  - method: test
    manual: TC-028
  - method: test
    automated:
    - test/actions/result-lists.test.ts — redefining the term drops its saved list
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: result lists'
  argument: A freshly gathered usages list, from the lasso path, is shown manually
    in TC-028; dropping the saved list on redefine, so the next request gathers
    fresh, is a JS decision tested automatically.
```

---

### TC-043 — Redefine and Find Usages refuse a term with two physical copies

```yaml
id: TC-043
title: Redefine and Find Usages refuse a term with two physical copies
traces_to:
- REQ-048
- REQ-078
verification:
  methods:
  - method: test
    manual: TC-017
  - method: test
    automated:
    - test/actions/duplicate-refusal.test.ts
    - test/unit/refusals.test.ts
  - method: inspection
    of: all source files
    checklist: test/structure/shared-paths.test.ts — the refusal is worded only
      in duplicateCopiesRefusal
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: duplicate-copies refusal'
  argument: TC-017 shows the refusal message on the tablet for assigning a
    definition; redefining and finding usages go through the same Term
    Operations handler and message path with the same helper, and each refusal
    is tested automatically.
```

---

### TC-044 — Every button and tap asks for permission first and cancels if not granted

```yaml
id: TC-044
title: Every button and tap asks for permission first and cancels if not granted
traces_to:
- REQ-170
- REQ-180
verification:
  methods:
  - method: test
    manual: TC-039
  - method: test
    manual: TC-040
  - method: test
    automated:
    - test/structure/permission-gate.test.ts
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: permission gate'
  argument: TC-039/040 show the dialog and cancellation on the tablet for Insert
    Reference; every other entry point is tested to ask first and to touch nothing
    when not granted, and the test fails if an entry point is added without being
    covered.
```

---

### TC-045 — Markers and outlines land on the ink whatever scale its strokes carry

```yaml
id: TC-045
title: Markers and outlines land on the ink whatever scale its strokes carry
traces_to:
- REQ-050
verification:
  methods:
  - method: test
    manual: TC-020
  - method: test
    automated:
    - test/unit/coordinates.test.ts
  - method: analysis
    by: 'DECISIONS.md 2026-12-07 — Verification argument: screen positions from
      the page scale'
  argument: TC-020 shows marker placement on the tablet for ordinary ink; the conversion
    is shared by every placement, cannot take a stroke's own scale, and is tested
    for foreign-scale strokes against on-device data.
```

---

### TC-046 — Pen taps on the plugin's pop-ups leave no ink on the page

```yaml
id: TC-046
title: Pen taps on the plugin's pop-ups leave no ink on the page
traces_to:
  - B-078 (no REQ — pen/host input robustness, not plugin behavior; same class
    as TC-038's B-036 trace)
steps:
  - do: With the pen selected as the drawing tool, press "Terms" and tap Cancel with
      the pen.
    expect: Leaves no mark on the page where the pen tapped.
  - do: Press "Terms" again and tap a term with the pen.
    expect: Inserts the reference and leaves no mark where the pen tapped.
  - do: Press "Terms" → "Find orphans" (with at least one orphan) and tap an entry
      with the pen.
    expect: Opens the entry's page and leaves no mark where the pen tapped.
  - do: Finger-tap a term to show its spotlight, then dismiss the spotlight with a
      pen tap.
    expect: Dismisses the spotlight and leaves no mark where the pen tapped.
last_result:
  date: null
  checks: null
```

---

## Group: Term Operations button

### TC-047 — The plugin has one lasso button

```yaml
id: TC-047
title: The plugin has one lasso button, Term Operations
traces_to:
  - REQ-350
steps:
  - do: Lasso some handwriting and look at the lasso toolbar.
    expect: The plugin shows exactly one button, "Term Operations".
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
```

### TC-048 — A single applicable operation runs directly

```yaml
id: TC-048
title: When only one operation applies, it runs without a choice
traces_to: [REQ-360, REQ-400, REQ-410, REQ-450]
verification:
  methods:
    - {method: test, manual: TC-001}
    - {method: test, manual: TC-015}
    - {method: test, manual: TC-023}
    - {method: test, automated: ["REQ-400: plain handwriting → define", "REQ-410: the marker alone, term without definition → find usages only", "REQ-450: references only → the recover / live-reference path", "REQ-360/400: plain handwriting is defined at once, no choice"]}
    - {method: analysis, by: 'DECISIONS.md 2026-12-08 — Verification argument: Term Operations'}
  argument: Which operations a selection offers is decided by classify alone
    (automated, every kind of selection); a single one runs without the
    pop-up (automated). On the tablet, each single-operation path is seen
    once in its own manual case — define (TC-001), usages (TC-015), recover
    with its confirmation (TC-023).
```

### TC-049 — Several applicable operations show a choice

```yaml
id: TC-049
title: Several operations show a choice; choosing runs it, closing changes nothing
traces_to:
  - REQ-370
  - REQ-380
  - REQ-390
steps:
  - Pick a term with no definition; write some new ink next to it.
  - do: Lasso the term's ≝ marker together with the new ink, press "Term
      Operations".
    expect: A pop-up lists "Redefine term", "Assign definition", "Find usages", and
      Cancel.
  - do: Tap Cancel with the pen.
    expect: The pop-up closes, nothing on the page changes, and no dot is left where
      the pen tapped.
  - do: Repeat step 2, then choose "Find usages".
    expect: The term's usages list opens.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-050 — Which operations a selection offers

```yaml
id: TC-050
title: Each kind of selection offers the right operations
traces_to: [REQ-410, REQ-420, REQ-423, REQ-426, REQ-430, REQ-433, REQ-440]
verification:
  methods:
    - {method: test, manual: TC-049}
    - {method: test, automated: ["REQ-410/423: own ink without marker, nothing else → keep-only redefine, find usages", "REQ-420: own ink + new ink, no marker → redefine, find usages", "REQ-423/426: marker + some of the own ink, no new ink → keep-only redefine, labelled", "REQ-423: a stroke erased by hand first, the rest + marker → keep-only redefine (B-083)", "REQ-420/430: marker + new ink → redefine, assign, find usages", "REQ-433: marker + part of the definition → assign, find usages", "REQ-440: marker alone, term with a definition → detach, find usages", "REQ-423: all of the own ink + marker, no new ink → keep-only redefine too"]}
    - {method: test, automated: ["index.js registers exactly one lasso-toolbar button (REQ-350)", "the choice pop-up is only opened with classify's operations"]}
    - {method: analysis, by: 'DECISIONS.md 2026-12-08 — Verification argument: Term Operations'}
  argument: The pop-up lists exactly what classify returns (structure check),
    and classify's output for every kind of selection is tested
    automatically; the pop-up's rendering and choosing are seen once on the
    tablet (TC-049).
```

### TC-051 — Detaching a definition

```yaml
id: TC-051
title: Detaching a definition keeps its ink as ordinary writing, without asking
traces_to: [REQ-440, REQ-119]
verification:
  methods:
    - {method: test, manual: TC-016}
    - {method: test, automated: ["REQ-380/440: choosing Detach definition detaches it without asking"]}
  argument: TC-016 walks the whole detach on the tablet; the automated test
    adds that no confirmation is asked and the definition is gone.
```

---

## Group: Terms toolbar button

### TC-052 — The plugin has one toolbar button

```yaml
id: TC-052
title: The plugin has one toolbar button, Terms, which opens the picker
traces_to:
  - REQ-460
  - REQ-470
  - REQ-480
  - REQ-490
steps:
  - do: In a note with defined terms, open the toolbar.
    expect: The plugin shows exactly one button, "Terms".
  - do: Press "Terms".
    expect: The picker opens, listing the note's terms, with "Find orphans", "Repair
      terms" and "Cancel" below the list.
  - Cancel. Define terms until the picker no longer grows when opened (about 15).
  - do: Press "Terms" and scroll the list to its end.
    expect: The list scrolls inside its frame; "Find orphans", "Repair terms" and
      "Cancel" stay inside the pop-up the whole time.
last_result:
  date: 2026-12-08
  checks:
    - status: pass
      note: null
    - status: pass
      note: null
    - status: pass
      note: null
```

### TC-053 — Find orphans and Repair terms from the picker

```yaml
id: TC-053
title: The picker's Find orphans and Repair terms buttons run them
traces_to:
  - REQ-480
  - REQ-490
steps:
  - do: Press "Terms", then "Find orphans".
    expect: The orphan list appears (or says none were found) — no "Busy — please
      wait." in between.
  - Close the list.
  - do: Press "Terms", then "Repair terms".
    expect: A message confirms the recheck has completed.
last_result:
  date: null
  checks: null
```

### TC-054 — The picker with no terms

```yaml
id: TC-054
title: With no terms, the picker still opens and says so
traces_to:
  - REQ-500
steps:
  - do: In a new note with no terms, press "Terms".
    expect: The picker opens and says no terms are defined, in place of the list;
      "Find orphans", "Repair terms" and "Cancel" are there.
last_result:
  date: null
  checks: null
```

### TC-055 — Repair terms gives lost links back

```yaml
id: TC-055
title: Repair terms gives references back their link and brings off-page ones back
traces_to: [REQ-162, REQ-163]
steps:
  - Have a term with references on its own page and on another page.
  - On the other page, remove one reference's link by hand (lasso the
    reference, delete its link with the device's link tool) — its ink stays,
    no underline.
  - do: Press "Terms", then "Repair terms".
    expect:
      - The reference is underlined again.
      - Tapping it goes to the term.
last_result:
  date: null
  checks: null
```

### TC-056 — A redefine keeps references on the page

```yaml
id: TC-056
title: A redefine keeps every reference on its page, where it was
traces_to: [REQ-049]
verification:
  methods:
    - {method: test, manual: TC-008}
    - {method: test, automated: ["repeated redefines leave each reference where it is (no drift)", "REQ-049: a redefine never puts a reference past the page edge"]}
  argument: Placement is the plugin's own maths (automated, against the edge
    and over repeated redefines); TC-008 sees a redefine's references on the
    tablet.
```

### TC-057 — Every link-writing path leaves working links

```yaml
id: TC-057
title: Every operation that writes references leaves each with one working link
traces_to: [REQ-022, REQ-046, REQ-340, REQ-162, REQ-163]
verification:
  methods:
    - {method: test, manual: TC-003}
    - {method: test, manual: TC-008}
    - {method: test, manual: TC-022}
    - {method: test, manual: TC-023}
    - {method: test, manual: TC-031}
    - {method: test, manual: TC-055}
    - {method: test, automated: [test/actions/ref-links.test.ts]}
    - {method: test, automated: ["only refLinks.ts builds reference links", "only strokeLink.ts creates link elements"]}
    - {method: analysis, by: 'DECISIONS.md 2026-12-09 — Verification argument: one link writer'}
  argument: All six paths write links through one writer (structure check);
    its handling of every known tablet quirk is tested on each path
    (automated grid); link writing depends on the tablet, so each path keeps
    its own manual case.
```

### TC-058 — A picked entry is spotlighted on its page

```yaml
id: TC-058
title: Picking an entry in a result list spotlights that reference on its page
traces_to: [REQ-280]
steps:
  - Have a term with references on two pages, and at least one orphaned
    reference to another term.
  - do: Lasso the term's ≝ marker, press "Term Operations" (Find usages), tap
      the entry for the reference on the other page.
    expect: That page opens, and the spotlight's window is around exactly that
      reference, with the same margin a tapped term gets.
  - Tap anywhere to dismiss.
  - do: Press "Terms" → "Find orphans", tap an orphan's entry.
    expect: Its page opens, and the spotlight's window is around exactly that
      orphaned reference.
last_result:
  date: null
  checks: null
```

---

### TC-059 — Repair terms gives every term its preview back

```yaml
id: TC-059
title: Repair terms gives every term its preview back
traces_to:
  - REQ-164
verification:
  methods:
    - {method: test, manual: TC-060}
    - {method: test, manual: TC-008}
    - {method: test, manual: TC-058}
    - {method: test, automated: [repair-previews.test.ts, preview-capture.test.ts, "shared-paths.test.ts — Repair terms restores previews via repairPreviews → captureTermPreview", "shared-paths.test.ts — redefine, recover and Repair capture a term preview via captureTermPreview"]}
    - {method: analysis, by: "DECISIONS.md 2026-12-09 — Verification argument: Repair terms previews; DECISIONS.md 2026-12-10 — B-090 (its Verification argument)"}
  argument: Restoring a lost link to an existing image is tested by hand
    (TC-060). A missing image can't be set up by hand; its capture is the
    same one Redefine uses (TC-008 checks the preview), its page jump the
    same one a result-list pick uses (TC-058), and the automated tests
    cover which terms are captured, on which page, and the return to the
    starting page; the structure check keeps Repair on those shared parts.
```

---

### TC-060 — Repair terms brings back previews lost with the term list

```yaml
id: TC-060
title: Repair terms brings back previews lost with the term list
traces_to:
  - REQ-164
steps:
  - Open a note with at least one term. Close it, and rename it in the file
    manager.
  - do: Open the renamed note and press "Terms".
    expect:
      - A message says the term list was rebuilt.
      - After closing it, the terms are listed as text ("Term 1 · page N"),
        not as ink previews.
  - Close the list and go to a page holding no term.
  - do: Press "Terms", then "Repair terms".
    expect:
      - A message confirms the recheck.
      - You are still on the same page.
  - do: Press "Terms".
    expect: Every term shows its ink preview.
last_result:
  date: null
  checks: null
```

### TC-061 — A button press over a reference doesn't also tap it

```yaml
id: TC-061
title: Pressing Terms or Term Operations over a reference doesn't make the reference react
traces_to:
  - REQ-505
  - REQ-385
steps:
  - Define a term on page 1 and use it as a reference on page 2.
  - Open the sidebar's plugin list and note where the "Terms" button sits. Close the list.
  - Move the reference by lasso so it lies right under that spot. Turn to page 1 and back to page 2.
  - do: Open the plugin list and finger-tap "Terms" straight away.
    expect:
      - The term list opens.
      - No jump to page 1, no spotlight, no "This term no longer exists" message.
  - Close the term list.
  - do: Open the plugin list, wait about 5 seconds, finger-tap "Terms".
    expect:
      - The term list opens.
      - No jump to page 1, no spotlight, no "This term no longer exists" message.
  - Close the term list.
  - Lasso a few strokes so the lasso toolbar's "Term Operations" button lies right over the reference (move the lasso box if needed).
  - do: Finger-tap "Term Operations".
    expect: No jump to page 1, no spotlight, no "This term no longer exists" message.
  - Close whatever Term Operations opened.
  - do: Finger-tap the reference itself.
    expect: The note opens page 1 and shows the spotlight.
last_result: null
```
