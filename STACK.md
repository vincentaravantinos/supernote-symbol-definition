## Frame 1
- Process: Implementation (called from Bug investigation step 8, for B-016 + B-017)
- Step: 4 — Build and deploy
- Role: n/a (Developer/Integrator)
- Context: Both PLAN.md steps are coded (symbolTable.ts drops the once-per-session heal gate; App.tsx cache-busts the picker's preview <Image> URI) but not yet built, installed, or validated on-device. B-016/B-017 remain Pending in BACKLOG.md and DIAGNOSTIC.md/PLAN.md are still in place.
- Resume: Run `./buildPlugin.sh` + TypeScript check (Implementation step 4), have the user install and validate on-device (step 5), then continue through step 6 (delete PLAN.md), 7 (CHANGES.md), 8 (FEEDBACK.md if needed), 9 (DECISIONS.md if needed), 10 (propose commits). Then close B-016/B-017 per bug-lifecycle step 3 and remove DIAGNOSTIC.md per bug-investigation step 9.

## Frame 2
- Process: Bug investigation (B-018 — orphan report inserted mid-note instead of at the end)
- Step: 4 — Build and deploy
- Role: Triage Engineer
- Context: Instrumentation (checkpoints [A]-[E]) added to `generateOrphanReport` in `src/logic/orphanReport.ts`; build succeeded and `.snplg` was pushed to the device. Waiting on the user to install the new build, reproduce (fresh multi-page note, no prior report page, generate report), and share logcat tagged `[A]`-`[E]` to distinguish sub-hypothesis 2a (`getNoteTotalPageNum` returns the wrong value) from 2b (`insertNotePage`'s `page` param not honored as an absolute index).
- Resume: Ask the user to install the pushed build if not already done, reproduce, and share logcat. Then bug-investigation step 5 (validate hypothesis against the trace).

## Frame 3
- Process: Bug investigation (B-019 — no highlight on arrival after tapping a reference link)
- Step: 4 — Build and deploy
- Role: Triage Engineer
- Context: Passive instrumentation (`[B-019/A]` and `[B-019/B]`) added to `onMotionUp` in `src/index.ts`, guarding the `_highlightInFlight` bail and the `page !== _motionPage` bail respectively. Build succeeded and `.snplg` was pushed to the device (confirmed installed post-restart — no `[SymbolDefinition]` log lines yet, plugin genuinely not initialized). This bug is not reproducible on demand — it's a rare race between a native link's page jump and the JS bridge round-trip.
- Resume: Nothing to do until it recurs naturally. When the user reports it happening again, pull logcat for `[B-019/B]` (bug-investigation step 5) to confirm `page` differed from `_motionPage` as predicted.
