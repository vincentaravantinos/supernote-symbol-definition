## Frame 1
- Process: Bug investigation (B-052)
- Step: 2 — Report and ask
- Role: Triage Engineer
- Context: While validating CR-025 on-device, a tap intercepted by native UI (opened Settings instead of staying in the note) was wrongly treated as "definition missing" — marked a valid reference orphaned and showed a wrong error message. Hypothesis recorded in BUGS/B-052.md (Parked): `navigateToDefinition`'s `pollForPage` never reports whether it actually landed on the target page, so `onMotionUp` treats a failed poll the same as a successful one, then misreads "can't find the def strokes" as "genuinely deleted." Fix proposed but not agreed: make navigation report whether it actually landed, and treat "never landed" as inconclusive (silently bail, no orphan mark, no message) rather than confirmed-missing.
- Resume: Re-ask the user whether to follow the guess directly or diagnose deeper first (bug-investigation.md step 2), then continue the method from there.

