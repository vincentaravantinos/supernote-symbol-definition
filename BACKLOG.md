# Backlog

Full bug context lives in `BUGS/B-NNN.md`. Feature items are listed here directly.

---

## Open features

- F-007 - Mostly resolved: "Inspect Orphans" now navigates via real native text links (`Link` category=0) on a generated report page, not a page-navigation API — Ratta's help wasn't needed after all. What's still blocked on the SDK: "Go to definition" only works today because the user's own tap on a native stroke link triggers navigation and the plugin just detects and reacts to it; a real navigate-to-page API would let the plugin trigger that jump directly instead. Low priority — current behavior already works correctly, this would only simplify the internals.

---

## Open bugs

| ID                     | Status  | Summary                                                                                  |
|------------------------|---------|------------------------------------------------------------------------------------------|
| [B-006](BUGS/B-006.md) | Parked  | DEF stroke permanently deleted on second navigate-to-definition                          |
| [B-013](BUGS/B-013.md) | Pending | Page insertion/deletion silently drops symbols from the table (no self-heal)             |
