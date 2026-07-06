# Feedback for Ratta (r/Supernote_dev)

Terse, paste-ready notes for the plugin-preview thread. Two formats only — a
one-line doc request, or a bug as numbered repro steps + `expected:` / `observed:`.

---

doc of `PluginFileAPI.getElements` is unclear on which element types are returned. Proposal: document that only STROKE elements (type 0) appear in the result; TEXT (500), LINK (600), GEO (700), and PICTURE (200) elements are not included. This is non-obvious and breaks any design that stores plugin state in a non-stroke carrier element.

---

Bug: calling `getElements` while a two-finger swipe gesture is in progress crashes the note app (`std::out_of_range` SIGABRT on the Binder thread, `pc 0x0d1cc0` in `libc++_shared.so`).

1. User is on page N of a note.
2. User begins a two-finger swipe to navigate to page N+1.
3. Plugin calls `getElements(page=N, notePath)` on finger-down (action=0), before the gesture completes.
4. expected: `getElements` returns normally or blocks until the gesture settles.
5. observed: `std::out_of_range` SIGABRT in the note app; app restarts. Reproducible across page creation, note re-open after crash, and mid-swipe scenarios. Calling `getElements` on finger-up (action=1) instead is safe.

---

Bug: `getElements(page, notePath)` returns a different page's elements when called while the host app is mid-navigation to `page`.

1. Note has page 0 (def strokes) and page 1 (ref strokes). User is on page 1.
2. User taps a stroke link; host begins navigating to page 0.
3. Plugin calls `getCurrentPageNum()` in a tight loop concurrently with a call to `getElements(page=0, notePath)`.
4. expected: `getElements(page=0)` returns page 0's elements (def strokes).
5. observed: `getElements(page=0)` returns page 1's elements (ref strokes) while navigation is in flight. The element cache for page 0 is poisoned with page 1's data until a `reloadFile()` is issued after navigation settles.
