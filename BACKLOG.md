# Backlog

Full bug context lives in `BUGS/B-NNN.md`. Feature items are listed here directly.

---

## Open features

- F-007 - Improve "Inspect Orphans" with an in-place menu that navigates to an orphan's page directly on click, instead of today's generated report page — blocked by lack of a go-to-page API.
- F-008 - Orphan report page needs a wider left margin: the current `REPORT_MARGIN_X` is overridden/covered by the device's left-side toolbar, so row content near the left edge is obscured. Likely needs an asymmetric margin (more on the left than the right) rather than the current uniform value.
- F-009 - Group the orphan report by (now-undefined) symbol, with a visual preview above each group so the user can tell which symbol is gone — a picture or the reference's own strokes, whichever's simpler. Note: unlike the old modal popup (where a preview was ruled out — `generateLassoPreview` needs an active lasso on the *currently displayed* page), the report is a real note page now, so copying one orphaned reference's actual strokes onto it (same `serializeStroke`/`buildStroke` utilities `useSymbolAction`/`renameAction` already use) is straightforward — no lasso needed.

---

## Open bugs

| ID                     | Status  | Summary                                                                                  |
|------------------------|---------|------------------------------------------------------------------------------------------|
| [B-006](BUGS/B-006.md) | Parked  | DEF stroke permanently deleted on second navigate-to-definition                          |
| [B-013](BUGS/B-013.md) | Pending | Page insertion/deletion silently drops symbols from the table (no self-heal)             |
