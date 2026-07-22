# Symbol Definition Plugin — Specification

This document captures the behaviour the plugin is required to provide.
Implementation details belong in the code; this file is the source of truth
for *what* the plugin does, not *how* it does it.

## Overview

The plugin lets a Supernote user mark a piece of handwriting (e.g. a function
or variable name written while doing maths / pseudocode) as a **symbol
definition**, later insert **references** to that symbol elsewhere in the
note, jump from a reference back to its definition, and redefine a symbol so
that the definition and every reference update together.

Symbols are purely visual — identified by the ink itself, not by any
recognised text name. The user recognises their own handwriting in the picker.

The note keeps a **symbol table**: one entry per defined symbol, with its
definition location and the locations of all its references.

## Core operations

### Define symbol
**Trigger**: user lassoes plain handwriting — nothing tagged as an existing
definition's ≝ marker or definition strokes — and presses **Define/Rename Symbol**.
The same button also handles redefining an existing symbol; see "Redefine
symbol" below for how the two are told apart.

**Outcome**:
- The lassoed strokes are registered as a new symbol's definition in the
  symbol table (identified by an internal ID; no text name is extracted).
- A ≝ text element is inserted at the right edge of the definition's
  bounding box, vertically centered, as the visual marker. It carries the
  tag `SD_DEFMARK:<id>` in `userData`.
- The symbol becomes available for use everywhere in the note.

### Use a defined symbol (insert a reference)
**Trigger**: user presses the plugin's **Use Defined Symbol** button (sidebar
/ toolbar, not lasso-dependent), picks a symbol from a list of all symbols
defined in the file.

**Outcome**:
- The picker shows a visual preview of each defined symbol's ink. The user
  taps one to insert it.
- A copy of the symbol's definition strokes is inserted at a fixed position
  on the current page; the user lasso-drags it into place.
- The inserted copy is marked visually as a reference by an underline via a
  native stroke link whose destination is the definition's page. The underline
  is the sole visual indicator; references do not carry a ≝ annotation.
- Both a definition and its references are now underlined (F-011 — makes
  clear which strokes belong to the symbol, for definitions too); the ≝
  marker is the sole way to tell a definition apart from a reference. A
  definition's underline is purely visual (no navigation — it's already
  the destination), unlike a reference's, which is a real native stroke
  link.
- The symbol table records this new location as one of the symbol's
  references.

### Go to definition
**Trigger**: the user **finger-taps** a reference. Every reference is a
native stroke link whose underline doubles as the reference marking and
whose destination is the definition's page (the SDK offers no
page-navigation API, so navigation rides on the device's own link
mechanism). No button or lasso interaction is required.

**Outcome**:
- The plugin detects the finger tap via the motion listener and fires a
  highlight concurrently with the native link jump.
- A "Working…" indicator is shown from the moment the tap is detected until
  the highlight is inserted (or the attempt fails) — this can take a
  noticeable moment (page arrival + reload + highlight placement all involve
  device I/O), and without feedback a user has no way to tell that from a
  stuck/broken plugin. Same visual treatment as the busy indicator already
  used for Define/Use Symbol/Inspect Orphans.
- A temporary light-grey outline appears around the definition when the
  user arrives on that page — visible immediately, with no extra touch.
- The highlight is swept before the next plugin operation on that page.

### Redefine symbol
**Trigger**: there is no separate button — redefinition shares the
**Define/Rename Symbol** button with fresh definitions. The user writes replacement
handwriting on the page, then lassoes it together with the existing
definition's ≝ marker (and/or its tagged definition strokes, if not erased
first) and presses **Define/Rename Symbol**. Two equivalent workflows both work,
since detection is based on what's tagged in the selection, not on how the
user got there:
- Erase the old definition ink by hand first (leaving only the ≝ marker in
  place), write the new ink where the old ink was, then lasso the ≝ marker
  together with the new ink.
- Or skip erasing: lasso the old definition ink, the ≝ marker, and the new
  ink all together — the plugin deletes the old ink for you.

The plugin tells "define" from "redefine" by whether the lassoed selection
contains anything tagged as belonging to an existing definition (the ≝
marker and/or `SD_DEF`/`SD_DEFM`-tagged strokes). If so, every *untagged*
stroke in the selection is treated as the new definition content for that
symbol id. If not, the selection is a fresh definition (see above).

Once detected as a redefine (and only then — a fresh definition is not
gated), the plugin asks for confirmation ("This will rename the symbol",
OK/Cancel) before making any change. Cancelling leaves the note
untouched and reports the rename was cancelled; nothing runs (no
`ensureHealthy`, no mutation) unless the user confirms.

**Outcome**:
- The definition's ink is replaced with the new (untagged) strokes from the
  selection; any old tagged definition strokes still present in the
  selection are deleted.
- Every reference to the symbol, on any page, is replaced with the new ink
  too.
- The old ≝ annotation (SD_DEFMARK) is deleted; a new one is placed at the
  right edge of the new definition's bounding box, vertically centered.
- References carry no ≝ annotation; their stroke links are rebuilt in place.
- The symbol table entry is updated (same id, same reference locations).

### Orphaned references (automatic, on-page)
**Trigger**: the user's first settled single-finger tap on a page, after
arriving on it, when that page holds a reference whose definition has been
deleted by hand — **or** running "Inspect orphaned references" (below),
which proactively triggers this same warning for every page it finds an
orphan on, without waiting for a tap.

**Outcome**:
- A ⚠ marker is inserted next to the orphaned reference.
- Detection is per-page and touch-driven when tap-triggered — it does not
  fire on page-turn arrival by itself (swipe) or on pen/stylus input; only
  a settled finger tap triggers it that way. See `BUGS/B-012.md` for why.
  This restriction does not apply to the report-triggered path, which
  reaches every orphan page directly.
- Re-running "Inspect orphaned references" does not insert duplicate
  markers on a page already warned (tap-triggered or report-triggered).

### Inspect orphaned references (manual, note-wide)
**Trigger**: user presses the plugin's **Inspect Orphaned References** button
(sidebar / toolbar, not lasso-dependent, distinct from **Use Defined
Symbol**).

**Outcome**:
- The plugin scans the whole note (every page) for references whose
  definition no longer exists — not just the current page, and not
  contingent on the automatic on-page warning having fired yet.
- Every orphan the scan finds gets its ⚠ marker inserted immediately, on
  its own page, the same way the automatic on-page trigger would — the
  user doesn't have to separately visit and tap each page to reveal it.
- Results are written as a **report page**, appended to the end of the
  note, grouped by symbol: each group starts with a small **ink preview**
  — a copy of one of that symbol's own orphaned reference's strokes, since
  every reference is already a full copy of the original definition ink —
  so the user can visually recognize which symbol is gone, the same way
  they'd recognize it in the "Use Symbol" picker. Below the preview, one
  tappable entry per orphaned reference in that group, each labeled with
  its page number and backed by a real native text link (`Link`,
  `category=0`) targeting that reference's page. Tapping an entry navigates
  there exactly like tapping a normal reference — this works without any
  SDK page-navigation API because the native link-tap mechanism does the
  navigating, the same trick "Go to definition" already relies on.
- Repeat use **replaces** the previous report page rather than appending
  another one: the report page is tagged so the plugin can find and remove
  it before writing a fresh one. The report is a snapshot at generation
  time — it does not update itself if the user later fixes an orphan; re-run
  to refresh it.
- If there are more orphaned groups than fit legibly on one page (preview +
  rows per group takes more vertical space than a flat list did), the
  report is capped by whole groups — never cutting a group off mid-list —
  and says so ("+N more group(s) — resolve some and re-run") rather than
  growing unbounded or spilling onto additional pages.
- Row content keeps clear of the device's own on-screen chrome (the
  left-side toolbar), which a uniform margin does not — the left margin
  must be wide enough on its own, independent of whatever the right margin
  needs.
- This is read-only *for the note's actual content* — the plugin does not
  delete references or symbol-table entries here, only the report page
  itself is plugin-managed (created/replaced). Inspection locates orphans so
  the user can act on the underlying ink by hand (erase, redefine,
  leave as-is).
- Creating/removing the report page is a file-level mutation, not a
  lasso-pipeline edit, so it is **not covered by the device's native undo**
  (see SDK_DOC.md). A user who doesn't want the report page has to delete it
  by hand, or just re-run the feature to replace it.

## Persistence requirements

**Hard requirement**, as for every Supernote plugin: state must survive the
device being powered off, the app restarting, or the page being reloaded
between operations. After power-on, the user must be able to define, use, go
to, or rename a symbol without the plugin losing track of:

- the symbol table (every symbol's definition location and reference locations),
- which on-page elements are definitions vs. references, and which symbol
  they belong to.

All of this must live in element `userData` and/or the element list itself —
no state may live only in JS memory across operations. (See
`supernote-plugin-template`'s `SDK_DOC.md` for the established
`userData`-tagging pattern this plugin should follow.)

## Data model (sketch — refine during implementation)

- A note-level **symbol table** element (one per note), holding a JSON list of
  symbols: `{ id, defPage, refs: [{page, refId}] }` — no text name.
- Definition and reference elements tagged with a prefix carrying the symbol
  `id` (e.g. `SD_DEF:<id>`, `SD_REF:<id>`), analogous to collapse_expand's
  `CE_PART:`/`CE_MASK:` tagging.
- `SD_DEFMARK:<id>` — a TEXT element inserted at the right edge of the
  definition bounding box, vertically centered, displaying ≝.
- Visual marking: both definitions and references are underlined; the ≝
  TEXT annotation is the sole way to tell them apart. A reference's
  underline is a real native stroke link (navigates on tap); a
  definition's is a purely visual decoration (no navigation, no tap
  behavior — it's already the destination).

## Scope decisions (confirmed 2026-06-12)

- Symbols are scoped to a single `.note` file: a symbol defined in one note
  is only listed and usable inside that note.
- v1 symbol content is **handwritten strokes only**; pictures, text boxes
  and geometry in a Define selection are ignored (with a notice).
- Deleting a definition or reference by hand (eraser, lasso-delete) cannot
  be intercepted by a plugin. Defined behaviour: references to a deleted
  definition become inert ink; the symbol-table entry for a definition found
  missing is silently dropped on the next heal (`ensureHealthy`). Discovery
  of the resulting orphaned references is per "Orphaned references" above —
  automatic on-page warning, or manual note-wide inspection.
- Known v1 limitation: inserting/deleting pages shifts page numbers. There
  is **no self-repair** for this today (`BUGS/B-013.md`) — `healTable`
  trusts each symbol's stored `defPage`/`ref.page` and never re-discovers a
  tag that has moved, so a shift can make it conclude a definition or
  reference is gone and silently drop it from the table, even though the
  ink is intact one page over. The orphan-report feature deliberately
  appends its own page at the very end of the note rather than adjacent to
  the user's current page, specifically to avoid triggering this on every
  use (see DECISIONS.md).

## Open questions / SDK feasibility risks (to validate before implementation)

These came out of a first pass over `sn-plugin-lib` 0.1.43's type definitions
and should be validated on-device before committing to a design:

1. **"Go to definition" page navigation.** *Resolved (design):* no API
   changes the user's current page, so references double as native stroke
   links (underline style) targeting the definition's page, and the plugin
   pre-inserts the highlight at button-press time (see Go to definition).
   Still to validate on-device: stroke-link insertion via `insertElements`
   (underline rendering, tap-jump on the recomputed link area), cross-page
   highlight rendering, and the optional direct-tap detection.

2. **Multiple plugin buttons.** `registerButtonRes`/`PluginManager.
   registerButton` (type 1 sidebar, 2 lasso toolbar, 3 doc-selection toolbar)
   can register several buttons with distinct ids. Three simultaneous
   lasso-toolbar buttons were confirmed to work on-device, so "Define Symbol"
   and "Rename Symbol" shipped as separate buttons (go-to-definition needed
   no button — it's finger-tap-only). *Revisited:* the single-button fallback
   sketched here originally is now adopted anyway, not because three buttons
   don't fit, but because a shared button reads better to the user — see
   "Redefine symbol" above. The lasso toolbar now has one button ("Define
   Symbol") instead of two; a sidebar button still hosts "Use Defined
   Symbol" (plus "Inspect Orphans", added later).

3. **Recognizing a symbol's name from handwriting.** *Resolved (dropped):*
   symbols are purely visual — no name is extracted. The picker shows ink
   previews; `recognizeElements` is not used.

4. **Auto-expanding the lasso to a symbol's full content.** The plugin cannot
   intercept the lasso gesture itself. On button press, it reads whatever was
   lassoed, finds the symbol id from any tagged element touched, then acts on
   the symbol's full stored `nums[]` regardless of what was precisely
   lassoed — visually highlighting/expanding the on-screen lasso is a
   nice-to-have, not required for the action to work correctly.

5. **Rename input UI ("draw new strokes in a window").** *Resolved:* no
   ink-capture API exists for a plugin-rendered drawing canvas, so rename
   uses the alternative now specified under "Rename symbol": write the new
   name on the page, lasso *both* the definition and the new handwriting,
   press **Rename Symbol** (no modal drawing window).

6. **Cross-page edits.** `getElements` / `insertElements` / `deleteElements`
   / `modifyElements` all take an explicit `page` argument — editing a
   different page's elements while the user is viewing another page is
   supported at the data layer. This de-risks rename-propagation and
   reference-insertion across pages.

7. **Note-wide orphan scan cost and data source (F-006).** The symbol table
   cannot be trusted as the source of an orphan's reference locations: once
   `ensureHealthy`/`healTable` has run in a session, a symbol whose
   definition is missing is dropped from the table entirely, taking its
   `refs[]` with it. Finding orphans reliably therefore requires a per-page
   tag scan of the whole note (same pattern as `symbolTable.ts`'s existing
   `buildTableFromScan`, which already distinguishes `def` from `ref` tags
   per symbol id — though today it silently discards refs whose def was
   never found, which is exactly the orphan case F-006 needs to keep instead
   of drop). Per SDK_DOC.md, `getElements` cost scales with page size, so a
   full-note scan on a long note is not instant — needs a busy indicator
   (existing `showBusy`/`showPluginView` pattern) and a sane page cap, to be
   settled during architecture review.
