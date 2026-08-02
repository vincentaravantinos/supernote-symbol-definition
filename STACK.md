## Frame 1
- Process: Change Request
- Step: 2 › Feature process — step 4 › Implementation — step 5
- Role: Test Manager
- Context: CR-019 (mark only the tapped orphan, not a whole-page scan) implemented (refRectCache.ts orphan cache/hitTestOrphan, orphanWarning.ts markOrphanInstance, index.ts wiring) and on-device. Fixed one real bug in the new code along the way (markOrphanInstance had no busy-guard, now gated on !isBusy()). B-051 (stale/out-of-bounds defPage), which was blocking "Use Symbol" testing, is now fixed and closed. TC-006/TC-015's actual per-tap-orphan-marking behavior has still not yet been observed on-device at all.
- Resume: Get a genuinely untouched new note (not one edited down from an older note) and validate CR-019's TC-006/TC-015 scenarios on it.
