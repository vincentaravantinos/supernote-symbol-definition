# Backlog

Full bug context lives in `BUGS/B-NNN.md`. Feature items are listed here directly.

---

## Open features

- F-007 - Improve "Generate Orphan Report" with an in-place menu that navigates to an orphan's page directly on click, instead of today's generated report page — blocked by lack of a go-to-page API.
- F-009 - Add a context menu "Generate Usages Report" that enables the user to select a given symbol and show all the usages of that symbol - in a format similar to the orphan report
- F-010 - When there is no more orphan and the user pressed 'Generate Orphan Report' then the plugin shall remove the previous report if there was one
- F-011 - underline the symbol definition to make it clearer to the user which strokes are part of the symbol name
- F-012 - Show the symbol's screenshot in the rename confirmation dialog (F-008 follow-up) — `showRattaDialog` is text-only, so this likely needs the plugin's own React view instead of the native dialog.
- Bug: when picking a symbol for usage, the picture of the symbol sometimes includes the marker ≝ - it should not
- Bug: when renaming a symbol some new very small strokes (dot, or little dash) always show up in a specific part of the page, it's very strange and seems to happen at every rename.
---

## Open bugs

| ID                     | Status  | Summary                                                                                  |
|------------------------|---------|------------------------------------------------------------------------------------------|
| [B-015](BUGS/B-015.md) | Pending | Orphan report has false-positive orphans and wrong-page links                            |
| [B-016](BUGS/B-016.md) | Pending | "Use Symbol" picker shows deleted symbols (stale table, not re-validated)                |
| [B-017](BUGS/B-017.md) | Pending | "Use Symbol" picker shows pre-rename ink after a redefine                                |
| [B-018](BUGS/B-018.md) | Pending | Orphan report page inserted near current page instead of at the end                      |
| [B-019](BUGS/B-019.md) | Pending | No highlight on arrival after tapping a reference link                                   |
