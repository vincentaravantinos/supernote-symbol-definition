# Backlog

Full bug context lives in `BUGS/B-NNN.md`. Feature items are listed here directly.

---

## Open bugs

| ID | Status | Summary |
|----|--------|---------|
| [B-003](BUGS/B-003.md) | Pending | `checkOrphanedRefs` crash — fix needs await + cancellation guard |
| [B-006](BUGS/B-006.md) | Parked | DEF stroke permanently deleted on second navigate-to-definition |

## Fixed bugs

| ID | Summary |
|----|---------|
| [B-005](BUGS/B-005.md) | Highlight frame absent on cross-page navigate-to-definition |
| [B-001](BUGS/B-001.md) | `std::out_of_range` crash from stale table carrier `numInPage` |
| [B-002](BUGS/B-002.md) | Second Define Symbol overwrote first symbol in table |
| [B-004](BUGS/B-004.md) | `reloadFile()` hang after `writeTable` |

---

## Open features

### F-001 — Re-enable orphan warning

Orphan warning (`checkOrphanedRefs`) is currently disabled pending B-003 fix. Once B-003 is resolved and confirmed, re-enable it and verify on-device.
