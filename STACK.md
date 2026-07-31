## Frame 1
- Process: Testing
- Step: 1 — Verify all test cases
- Role: Test Engineer
- Context: Running TEST_CASES.md on-device. TC-001, TC-002 pass; TC-003 just failed (no highlight outline on arrival, note: "it navigated but the frame didn't show. Then I swiped page and tried again and it worked."); TC-009 also failed earlier (orphan report page-cap shows "+3 more group(s)" without reaching the end of the page) and still needs a bug opened for it. TC-004 through TC-008 were last verified 2026-07-30 (not yet re-verified this session). TC-010 through TC-016 not yet run.
- Resume: Continue running remaining/older TEST_CASES.md entries (re-verify TC-004–TC-008, then TC-010 onward), and open a bug investigation for TC-009's failure the same way as TC-003's. Also: user flagged that TC-009's expected condition ("The report shows only whole groups (never cuts a group off mid-list)") is stale — REQ-068 was amended (by B-040's fix) to add an exception for a single oversized group being truncated within itself, but TC-009's expected text was never updated to match. Needs a Test Engineer pass to reword TC-009 (and confirm no other test case references the old wording) before re-closing this frame.

## Frame 2
- Process: Bug investigation
- Step: 5 — Validate hypothesis on device
- Role: Triage Engineer
- Context: B-044 (no highlight outline after tapping a reference) is Parked — non-reproducible on retry, but `[B-044]` guard-bail logging is now built into the installed plugin and stays armed for whenever it next recurs. No further action possible until it does.
- Resume: When B-044 next recurs, pull logcat immediately and check for the `[B-044]` line; then offer to resume Frame 1 (Testing).

## Frame 3
- Process: Bug investigation
- Step: 5 — Validate hypothesis on device
- Role: Triage Engineer
- Context: B-045 ("No orphaned references found." message doesn't appear) — instrumented build installed; first repro attempt after install did not reproduce (logcat showed a clean, fast success — 5ms close→reopen gap, which undermines the original "too fast" theory). Both real failures happened later in an already-warm session, suggesting something session-accumulated rather than pure timing. Waiting on the user to hit the failure again during normal use so logcat can be pulled immediately.
- Resume: When B-045 next recurs, pull logcat immediately and filter for `[B-045]`.
