# Backlog

Full bug context lives in `BUGS/B-NNN.md`. Feature items are listed here directly.

---

## Open features

- F-007 - Improve "Generate Orphan Report" with an in-place menu that navigates to an orphan's page directly on click, instead of today's generated report page — blocked by lack of a go-to-page API.
- F-009 - Add a context menu "Generate Usages Report" that enables the user to select a given symbol and show all the usages of that symbol - in a format similar to the orphan report
- F-010 - When there is no more orphan and the user pressed 'Generate Orphan Report' then the plugin shall remove the previous report if there was one
- Bug C: when renaming a symbol, the underlining stroke (for the definition, not for the reference!) shall be redrawn to match the new symbol strokes length
- Bug D: When using a symbol, add a 'working...' pop up before the selector menu shows up (Rationale: the selector menu itself seems to take time to show up)

---

## Open bugs

| ID                     | Status  | Summary                                                                                  |
|------------------------|---------|------------------------------------------------------------------------------------------|
| [B-015](BUGS/B-015.md) | Pending | Orphan report has false-positive orphans and wrong-page links                            |
| [B-016](BUGS/B-016.md) | Pending | "Use Symbol" picker shows deleted symbols (stale table, not re-validated)                |
| [B-017](BUGS/B-017.md) | Pending | "Use Symbol" picker shows pre-rename ink after a redefine                                |
| [B-018](BUGS/B-018.md) | Pending | Orphan report page inserted near current page instead of at the end                      |
| [B-019](BUGS/B-019.md) | Pending | No highlight on arrival after tapping a reference link                                   |
| [B-027](BUGS/B-027.md) | Parked  | Native crash (std::out_of_range SIGABRT) shortly after "Use Symbol"                       |
