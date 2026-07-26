# Test Cases

---

### TC-001 — Define a new symbol
Traces to: REQ-010, REQ-011, REQ-012, REQ-013

Steps:
1. On a blank page, write a short symbol (a few connected strokes).
2. Lasso it and press "Define/Rename Symbol".
3. Open "Use Defined Symbol" from the sidebar.

Expected: the ink now has a ≝ marker at its right edge, vertically
centered, and an underline (no navigation on tap). The symbol appears in
the "Use Defined Symbol" picker with a preview matching what you wrote.

Last result: —

---

### TC-002 — Use a defined symbol (insert a reference)
Traces to: REQ-020, REQ-021, REQ-022

Steps:
1. With at least one symbol already defined, go to a different page.
2. Press "Use Defined Symbol", pick the symbol from the picker.
3. Lasso-drag the inserted copy into place.

Expected: a copy of the definition's ink appears at a fixed insertion
point, underlined (no ≝ marker). After dragging it into place, it stays
underlined at its new position.

Last result: —

---

### TC-003 — Go to definition via tap
Traces to: REQ-030, REQ-031, REQ-032, REQ-033

Steps:
1. From a page with a reference, finger-tap the reference's underlined ink.
2. Watch for a "Working…" indicator.
3. Observe arrival on the definition's page.
4. Tap elsewhere on that page (a settled tap that misses any reference).

Expected: "Working…" shows immediately on tap and clears once you arrive;
the definition is highlighted with a temporary light-grey outline visible
without any further action. After the next tap on that page, the
highlight is gone (swept).

Last result: —

---

### TC-004 — Redefine via erase-first workflow
Traces to: REQ-040, REQ-041, REQ-044, REQ-045, REQ-046

Steps:
1. Pick a symbol with at least one reference on another page.
2. On the definition's page, erase the old ink by hand, leaving only the ≝ marker.
3. Write new ink in its place.
4. Lasso the new ink together with the ≝ marker, press "Define/Rename Symbol".
5. Visit the reference's page.

Expected: the definition now shows the new ink, with the ≝ marker and
underline both repositioned/resized to match it — no leftover old-sized
underline. The reference on the other page also now shows the new ink,
underlined to match its new size.

Last result: —

---

### TC-005 — Redefine via extend workflow (old ink kept, new ink added)
Traces to: REQ-040, REQ-042

Steps:
1. Pick a symbol with at least one reference on another page. On its
   definition page, write additional new ink near (not erasing) the old
   definition ink.
2. Lasso the old definition ink, the ≝ marker, and the new ink all
   together, press "Define/Rename Symbol".

Expected: the definition now shows *both* the old ink and the new ink
together (nothing deleted) as its updated content, with the marker and
underline resized to match the combined ink. The reference on the other
page shows the same combined ink.

Last result: —

---

### TC-006 — Automatic on-page orphan warning (tap-triggered)
Traces to: REQ-050, REQ-051, REQ-052

Steps:
1. Define a symbol, use it as a reference on another page.
2. Erase the definition ink by hand (do not use Define/Rename Symbol).
3. Navigate to the reference's page via swipe only — do not tap yet.
4. Settle a single finger tap on the page (missing the reference ink).
5. Re-trigger the same tap again.

Expected: no warning appears after the swipe alone (step 3). After the
settled tap (step 4), a ⚠ marker appears next to the orphaned reference.
Repeating the tap (step 5) does not add a second ⚠ marker.

Last result: —

---

### TC-007 — Generate Orphan Report (with orphans present)
Traces to: REQ-060, REQ-061, REQ-062, REQ-063, REQ-064, REQ-065, REQ-066, REQ-069

Steps:
1. Create at least one orphaned reference (as in TC-006) on a page you
   are not currently viewing.
2. From any page, press "Generate Orphan Report".
3. Visit the orphan's page directly (without using the report).
4. Run "Generate Orphan Report" again.
5. Inspect the report page's left edge against the device's own
   left-side toolbar chrome.

Expected: a report page appears at the very end of the note, grouped by
symbol with an ink preview and a tappable, page-labeled entry per orphan;
tapping an entry navigates like a normal reference. Step 3 shows the ⚠
marker already placed (from step 2's scan), without needing to tap. The
second run (step 4) replaces the report page rather than adding another.
Row content (preview, text, links) is not obscured by or overlapping the
device's toolbar.

Last result: —

---

### TC-008 — Generate Orphan Report with zero orphans (stale report cleanup)
Traces to: REQ-067

Steps:
1. With an existing report page from a prior run, resolve every orphan
   (redefine or otherwise make sure no orphaned references remain).
2. Press "Generate Orphan Report".

Expected: the stale report page is removed entirely (not just cleared to
blank) — the note's page count decreases by one, and no report page
remains.

Last result: —

---

### TC-009 — Orphan report page-cap with many groups
Traces to: REQ-068

Steps:
1. Create enough distinct orphaned symbols/groups that they cannot all
   fit legibly on one report page.
2. Run "Generate Orphan Report".

Expected: the report shows only whole groups (never cuts a group off
mid-list) and ends with a "+N more group(s) — resolve some and re-run"
note instead of overflowing onto a second page.

Last result: —

---

### TC-010 — Orphan report is read-only for note content
Traces to: REQ-070

Steps:
1. Generate an orphan report.
2. Confirm the underlying orphaned references and definitions are
   unchanged by the act of generating the report (only the report page
   itself was added).

Expected: no reference or definition is deleted/modified by generating
the report.

Last result: —

---

### TC-011 — Persistence across restart
Traces to: REQ-080

Steps:
1. Define a symbol, use it as a reference.
2. Power off the device (or force-stop the note app/plugin host).
3. Power back on, reopen the note.
4. Press "Use Defined Symbol" and "Go to definition" on the reference.

Expected: the symbol survived — the picker still lists it, and tapping
the reference still navigates to the correct definition page.

Last result: —

---

### TC-012 — Symbol scoped to a single note
Traces to: REQ-090

Steps:
1. Define a symbol in note A.
2. Open a different note, B, and press "Use Defined Symbol".

Expected: the symbol defined in note A does not appear in note B's
picker.

Last result: —

---

### TC-013 — Non-stroke content ignored on Define
Traces to: REQ-091

Steps:
1. Lasso a selection containing handwritten strokes plus a non-stroke
   element (e.g. a picture or text box, if easily available) alongside
   plain handwriting.
2. Press "Define/Rename Symbol".

Expected: only the handwritten strokes become the definition; the
non-stroke element is ignored, and the user is shown a notice that it was
skipped.

Last result: —

---

### TC-014 — Survives a page insert/delete elsewhere in the note
Traces to: REQ-092 (currently unmet — known v1 limitation, `BUGS/B-013.md`)

Steps:
1. Define a symbol on some page, and use it as a reference on a later page.
2. Insert or delete a page anywhere *before* the definition's page (e.g.
   via the device's own page-management UI, not the plugin).
3. Press "Use Defined Symbol" and "Go to definition" on the reference.

Expected: the symbol is still listed and the reference still navigates
to the definition correctly. Known to currently fail (B-013) — record
the actual failure mode observed, if any, in Last result.

Last result: —
