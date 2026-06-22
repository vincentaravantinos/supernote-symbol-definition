# Symbol Definition — Implementation Plan

Source of truth for behavior: `SPEC.md`. SDK behavior reference: `SDK_DOC.md`.
Proven patterns borrowed from the neighbor project `../collapse_expand`
(userData tagging, element serializer, busy/plugin view, crash-safe
insert-before-delete ordering, per-page rect cache).

## Architecture overview

### Key insight: references are stroke links

The SDK has **no page-navigation API** (confirmed against `sn-plugin-lib`
0.1.43 type definitions). But a **stroke link** (`Link.category = 1`,
`linkType = 0` note-page, `style = 0` solid underline) pointed at the
definition's page gives us, natively:

- the **underline** visual marking SPEC.md requires for references, and
- **tap-to-jump "go to definition"** with the device's own link UX.

So every inserted reference = copied definition strokes + one stroke link over
them whose `destPage` is the definition's page.

### Highlight on arrival (required by spec)

The highlight is inserted cross-page **at the moment the user finger-taps a
reference link**, before navigation lands. When the motion listener fires
`ACTION_DOWN` with `toolType=1` (finger), the plugin hit-tests a per-page cache
of reference rects; on a hit it launches `Promise.all`:

- **Insert branch**: write a transient light-grey GEO outline (`GEO_polygon`
  ring, tagged `SD_HL`) cross-page onto the definition page (spike 0.7 confirmed
  cross-page inserts persist to the real file).
- **Arrival branch**: tight-poll `getCurrentPageNum()` until current page equals
  defPage. No `setTimeout` is used — each bridge call resolves and ticks the JS
  runtime, sidestepping the SDK idle-timer constraint.

When both settle (insert done **and** current page = defPage), `reloadFile()` is
called on the now-current definition page. Since we are on that page,
`reloadFile()` refreshes its render cache and the highlight appears immediately —
no user touch required. Removal: every plugin operation sweeps stale `SD_HL`
elements before acting; a cleanup flag also triggers deletion on the next
`ACTION_DOWN` on the definition page.

### Data model — ground truth is distributed, the table is a rebuildable index

All state lives in element `userData` (hard persistence requirement). Two
layers:

**Ground truth (distributed, survives anything):**
- Definition anchor stroke: `userData = "SD_DEF:" + JSON({v, id, name})` —
  the *first* stroke of a definition carries the full symbol record.
- Other definition strokes: `userData = "SD_DEFM:<id>"` (member).
- Reference strokes: `userData = "SD_REF:<id>:<refId>"` — every stroke of one
  inserted reference instance shares a fresh `refId`.
- Highlight outline: `userData = "SD_HL:<page>"` (transient, swept).

**Index (one per note, fast lookup, rebuildable):**
- A small unobtrusive text-box element ("symbol table") on page 1,
  `userData = "SD_TABLE:" + JSON({v, symbols: [{id, name, defPage,
  refs: [{page, refId}]}]})`.
- Pages in the table are **hints**: every operation resolves elements on the
  hinted page *by tag* (never by stored `numInPage` — nums go stale after
  user moves, per SDK_DOC). If a hint misses, fall back to a full-note scan
  that rebuilds the table from the distributed tags.

**Self-healing & lazy deletion warning:** when an operation discovers a
symbol's definition or references vanished (user erased them — not
interceptable), it (a) warns: "Symbol 'foo': definition deleted, N references
remain", (b) drops dangling refs from the table. When a heal detects a
symbol's `defPage` shifted (page insert/delete), it also **rewrites that
symbol's reference links** so their `destPage` is correct again (auto-repair;
accepted v1 window: links can jump to a wrong page until a heal or rename
runs).

Element nums are never persisted; tags are the only durable identity.

### Operations → mechanics

| Operation | Trigger | Mechanics |
|---|---|---|
| Define | lasso plain strokes → button | serialize lassoed strokes; `recognizeElements` → name; confirm dialog; insert thickened, tagged copies; delete originals (insert **before** delete, crash-safe); add to table; `setLassoBoxState(2)`; `reloadFile()` |
| Use symbol | sidebar button → picker in plugin view | read def strokes fresh from def page (by tag); insert copies at a **fixed position** on the current page, tagged `SD_REF` (user lasso-drags into place); insert stroke link (underline + destPage); add ref to table |
| Go to definition | **primary**: tap the reference link (one gesture); **secondary**: lasso ref + button (info card) | Both paths call `goToDefWithHighlight(defPage, bbox, filePath)`: fires `Promise.all([insertSDHL, pollForArrival])` then `reloadFile()` on defPage. **Primary**: `ACTION_DOWN` (toolType=1, finger) hit-tests ref rect cache; on hit, starts the helper immediately — native link jump + highlight settle together. **Secondary**: lasso + button → lookup symbol → show info card "defined on page N" + start helper in background; user navigates manually. Highlight removed by next plugin operation (sweep) or next `ACTION_DOWN` on defPage. |
| Rename | lasso def strokes **+ freshly written new-name strokes** → button | recognize untagged strokes → new name; confirm; replace def ink (delete+insert at def anchor bbox, thickened, re-tagged); per ref page: resolve by tag, delete, insert new ink + new stroke link; update table |

Definitions are marked by re-inserting strokes with larger `thickness`
(delete+re-insert is the proven mutation path; spike 0.6 validates rendering).

### Buttons

Spike **three** lasso-toolbar buttons (type 2): "Define Symbol",
"Go to Definition", "Rename Symbol" — the spec's preferred layout; it's
unconfirmed the toolbar shows three plugin buttons (SPEC open question 2).
**Fallback (proven):** one dispatching button "Symbol" routing on selection
tags. Either way the selection is validated by tags (e.g. Rename requires
def-tagged + untagged strokes), so dispatch logic is shared. Plus **one
sidebar button** (type 1) "Use Symbol".

### Settled scope decisions (PO-confirmed 2026-06-12)

1. Highlight-on-arrival stays; button-first insertion mechanism; direct
   link-tap detection is a spiked enhancement.
2. Symbols scoped to a single `.note` file; **strokes only** in v1.
3. Rename input = lasso definition + freshly written new name together.
4. Try three lasso buttons (spike); fall back to one dispatching button.
5. Deletion of defs/refs cannot be intercepted → lazy warning + self-heal;
   references of a deleted definition become inert ink.
6. Use-symbol placement: fixed position on current page, user moves it.
7. Stale link `destPage` after page insert/delete accepted for v1, with
   auto-repair of a symbol's links whenever a heal detects its page shifted.

## Phase 0 — on-device spikes

Throwaway code behind the template button; findings → `SDK_DOC.md`.

- [x] **0.1** Three lasso-toolbar buttons registered — do all three show/fire?
- [x] **0.2** Sidebar button (type 1) — registers and fires while a note is
      open?
- [x] **0.3** Interactive plugin view — does a `Touchable` in the
      `showPluginView` view receive taps? (Picker depends on it. Fallback:
      iterate symbols with `showRattaDialog("Insert 'foo'?", "Next",
      "Insert")`.)
- [x] **0.4** Stroke link via `insertElements`: `style: 0` renders a solid
      underline? Tapping the (tight-bbox) area jumps to `destPage`?
- [x] **0.5** `recognizeElements` on short identifier-like handwriting —
      accuracy, latency, response shape.
- [x] **0.6** Re-insert a lassoed stroke with 2× `thickness` — renders
      thicker, points intact? (shift issue: EMR rescaling required — see
      SDK_DOC; fix incorporated in Phase 1 serializer.)
- [x] **0.7** Cross-page insert of a `GEO_polygon` outline on a non-current
      page + `reloadFile` — is it rendered when the user navigates there?
      **Finding**: `reloadFile()` only refreshes the current page's cache;
      cross-page inserts persist to the real file but only render on the target
      page after navigate-away + navigate-back. See SDK_DOC.
- [x] **0.8** ~~(enhancement gate)~~ **Required**: on `ACTION_DOWN` on the
      definition page (detected via motion listener + `getCurrentPageNum`),
      insert the highlight GEO on the current page + `reloadFile` → renders
      immediately. Pre-emptive cross-page insert cannot be used reliably.
- [x] **0.9** `Promise.all` highlight flow — **confirmed**. Insert and poll ran
      in parallel (~434ms insert, 17 polls at ~25ms each); `reloadFile()` from
      defPage made the GEO visible on first arrival with no touch. Tight-poll
      (no `setTimeout`) kept the runtime alive throughout. See SDK_DOC.

## Phase 1 — foundations

- [x] **1.1** `src/constants.ts` — `SD_TABLE:`/`SD_DEF:`/`SD_DEFM:`/`SD_REF:`/
      `SD_HL:` prefixes, schema version, button ids/names, thickness
      multiplier, fixed insert position, highlight styling.
- [x] **1.2** `src/model/types.ts` (new) — `SymbolRecord`, `SymbolTable`,
      `RefLocation`, `SerializedStroke`, tag-parse result types.
- [x] **1.3** `src/utils/tags.ts` (new) — build/parse the userData tag forms
      (pure functions, unit-testable).
- [x] **1.4** `src/utils/elementSerializer.ts` (new) — stroke-only
      serialize/build, trimmed from collapse_expand (EMR rescaling +
      translation kept as-is).
- [x] **1.5** `src/logic/symbolTable.ts` (new) — find/read table element
      (page-1 hint → full-scan fallback), create on first define, update
      (resolve fresh by tag before `modifyElements`), rebuild-from-scan,
      dangling-ref drop + deletion warning + link auto-repair hooks.
- [x] **1.6** `src/logic/resolve.ts` (new) — resolve tagged elements on a
      page (`getElements` + tag filter); full-note scan helper.

## Phase 2 — Define ✓

- [x] **2.1** `src/logic/defineAction.ts` (new) — full Define flow.
- [x] **2.2** `src/index.ts` — selection classifier (by tags) + routing
      (define; others alert "not yet implemented").
- [x] **2.3** `index.js` — register button(s) per spike 0.1 outcome.

## Phase 3 — Use symbol

- [ ] **3.1** `App.tsx` — plugin view doubles as busy card *and* symbol
      picker (names from table; tap → callback; transparent backdrop, solid
      card — e-ink rules). Per spike 0.3; else dialog-iteration fallback.
- [ ] **3.2** `src/logic/useSymbolAction.ts` (new) — sidebar flow: table →
      picker → copy def strokes (fresh, by tag) → insert tagged copies at
      fixed position + stroke link → table update → reload.
- [ ] **3.3** `index.js` — sidebar button wiring.

## Phase 4 — Go to definition

- [ ] **4.1** `src/logic/refRectCache.ts` (new) — per-page cache of
      `{rect, symbolId, refId, defPage, bbox, filePath}` entries. Populated when
      a reference is inserted (Phase 3) and lazily rebuilt from `getElements` on
      first `ACTION_DOWN` on a new page after restart. Exposed as
      `cacheRefRect(page, entry)` and `hitTest(page, x, y) → entry | null`.
- [ ] **4.2** `src/logic/highlightManager.ts` (new) — `goToDefWithHighlight(defPage, bbox, filePath)`:
      fires `Promise.all([insertSDHL(defPage, bbox, filePath), pollForPage(defPage)])`,
      then `reloadFile()`. `pollForPage` tight-polls `getCurrentPageNum()` (no
      `setTimeout`) until result equals defPage. Also exports `sweepHL(filePath, page)`
      called by every operation to delete stale `SD_HL` elements before acting.
- [ ] **4.3** `src/logic/gotoDefAction.ts` (new) — lasso `SD_REF` → lookup
      symbol → show info card ("'foo' defined on page N") + call
      `goToDefWithHighlight` in background (user navigates manually, secondary path).
- [ ] **4.4** `src/index.ts` + `index.js` — motion listener `ACTION_DOWN`
      (toolType=1, finger): hit-test refRectCache; on hit call
      `goToDefWithHighlight` immediately (primary path — one gesture).
      Route `SD_REF` lasso selections to gotoDefAction (secondary path).

## Phase 5 — Rename

- [ ] **5.1** `src/logic/renameAction.ts` (new) — split selection
      (def-tagged vs untagged); recognize + confirm; replace def ink
      anchored at old bbox; per ref page: delete by tag, insert new ink +
      new link; table update.
- [ ] **5.2** `src/index.ts` — route def+untagged → rename; def-only → info
      card.

## Phase 6 — wrap-up

- [ ] **6.1** Self-heal verification: hand-delete a ref / the def / the
      table element, exercise every operation, confirm warnings + repair.
- [ ] **6.2** CHANGES.md entry; SDK_DOC.md promotions from spikes;
      DECISIONS.md entry (links-as-references; distributed ground truth +
      rebuildable index; highlight-ahead-of-journey).

Each step ends with a build + review before the next, per AGENT.md. Phases
2–5 each leave the plugin shippable.
