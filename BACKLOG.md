# Backlog

Full bug context lives in `BUGS/B-NNN.md`. Feature items are listed here directly.

---

## Open features

- F-001 - Orphan warning (`checkOrphanedRefs`) is currently disabled pending B-003 fix. Once B-003 is resolved and confirmed, re-enable it and verify on-device.
- F-004 - Whatever mechanism we found for F-003 (ex. ≜), use the same annotation for the reference links ("used" symbols)
- F-005 - Warm the ref rect cache on first pencil-down after a page change, instead of on first finger tap. Benefit: in the typical workflow (arrive on page → write with pencil → tap a ref), the cache builds silently during the writing phase so the first ref tap feels instant. Without this, the cache always builds on the first finger tap, which is exactly when the user expects immediate navigation. Requires verifying that the motion listener receives stylus events (toolType=2) — currently filtered out in JS.

---

## Open bugs

| ID                     | Status  | Summary                                                                                  |
|------------------------|---------|------------------------------------------------------------------------------------------|
| [B-003](BUGS/B-003.md) | Pending | `checkOrphanedRefs` crash — fix needs await + cancellation guard                         |
| [B-006](BUGS/B-006.md) | Parked  | DEF stroke permanently deleted on second navigate-to-definition                          |

## Fixed bugs

| ID                     | Summary                                                                                                                    |
|------------------------|----------------------------------------------------------------------------------------------------------------------------|
| [B-010](BUGS/B-010.md) | Definition ≜ disappeared after rename — could not reproduce; stale install suspected      |
| [B-009](BUGS/B-009.md) | Reference strokes/link appeared independently movable — could not reproduce; controlTrailNums confirmed correct            |
| [B-008](BUGS/B-008.md) | App crash (std::out_of_range) on two-finger swipe — getElements called at ACTION_UP races with native turnPage            |
| [B-007](BUGS/B-007.md) | App crash (std::out_of_range) on two-finger swipe — getElements called at ACTION_DOWN races with native gesture processing |
| [B-005](BUGS/B-005.md) | Highlight frame absent on cross-page navigate-to-definition                                                                |
| [B-001](BUGS/B-001.md) | `std::out_of_range` crash from stale table carrier `numInPage`                                                             |
| [B-002](BUGS/B-002.md) | Second Define Symbol overwrote first symbol in table                                                                       |
| [B-004](BUGS/B-004.md) | `reloadFile()` hang after `writeTable`                                                                                     |


