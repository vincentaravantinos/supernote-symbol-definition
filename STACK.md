## Frame 1
- Process: Testing
- Step: 1 — Verify all test cases
- Role: Test Engineer
- Context: Running TEST_CASES.md on-device. TC-001, TC-002 pass; TC-003 just failed (no highlight outline on arrival, note: "it navigated but the frame didn't show. Then I swiped page and tried again and it worked."); TC-009 also failed — opened as B-049 ("failed to build/write report page content"), instrumented (`[B-049]` logs in orphanReport.ts), Parked after two clean on-device retries (non-reproducible, logging left armed). TC-004 through TC-008 were last verified 2026-07-30 (not yet re-verified this session). TC-010 through TC-016 not yet run.
- Resume: Continue running remaining/older TEST_CASES.md entries (re-verify TC-004–TC-008, then TC-010 onward). Also: user flagged that TC-009's expected condition ("The report shows only whole groups (never cuts a group off mid-list)") is stale — REQ-068 was amended (by B-040's fix) to add an exception for a single oversized group being truncated within itself, but TC-009's expected text was never updated to match. Needs a Test Engineer pass to reword TC-009 (and confirm no other test case references the old wording) before re-closing this frame.

## Frame 2
- Process: Change Request
- Step: 2 › Feature process — step 4 › Implementation — step 5
- Role: Test Manager
- Context: CR-015 implemented and on-device (build s1r8). Validation hit a rough patch: after the earlier B-050 crash+reboot, "Use Symbol" was completely unresponsive (no busy indicator) — traced to the plugin host not having re-registered after the crash, fixed with `adb shell am force-stop com.ratta.supernote.pluginhost`. Retried "Use Symbol" — busy indicator showed, then a second crash hit, this time matching B-027's exact signature (std::out_of_range, SIGABRT, Binder thread, libc++_shared.so). Logcat shows zero plugin JS log lines before the crash (it hit mid-healTable, before any checkpoint log), and this is the very first real-world exercise of CR-015's new repairMovedDefinitionLink delete+insert path — plausibly a new B-027 trigger path, not proven. About to record this as a new B-027 recurrence.
- Resume: After recording the B-027 recurrence, decide with the user whether to proceed with CR-015 validation as-is (retry again) or reconsider the fix given the correlation with B-027, then continue validating the actual navigation-repair behavior (tap the reference, check it lands on the new page).
