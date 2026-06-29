# Changes

## Unreleased

### Bug fixes
- **B-005**: Highlight frame now reliably appears when navigating across pages.
  Root cause: `getElements` returned the wrong page's elements when called
  concurrently with an in-flight page navigation. Fix: serialise
  `goToDefWithHighlight` — wait for page arrival and `reloadFile` before
  sweeping/inserting the highlight.

### Phase 4 — Go to definition
- Finger-tapping a reference link now highlights the definition on arrival: a
  light-grey outline appears around the definition strokes when the user lands
  on its page, with no extra interaction required.
- Highlight is inserted concurrently with navigation (Promise.all + tight-poll)
  so it is visible on first arrival.
- Highlight is swept before the next plugin operation on the definition page.
- "Go to Definition" lasso button removed — finger-tap is the only path needed.

### Phase 3 — Use symbol
- Sidebar button "Use Symbol" opens a picker listing all defined symbols with
  ink previews (captured via generateLassoPreview at Define time).
- Selecting a symbol inserts a copy of its definition strokes at the top-left
  of the current page, tagged as a reference and underlined via a native stroke
  link pointing to the definition page.

### Phase 2 — Define symbol
- Lasso strokes and press "Define Symbol" to register them as a symbol.
  Definition strokes are re-inserted at 2× thickness as a visual marker.
- Symbol table stored as a tagged stroke carrier on page 0 (persists across
  restarts; rebuilt automatically from stroke tags if lost).
