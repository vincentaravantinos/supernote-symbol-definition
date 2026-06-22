# Symbol Definition Plugin — Specification

This document captures the behaviour the plugin is required to provide.
Implementation details belong in the code; this file is the source of truth
for *what* the plugin does, not *how* it does it.

## Overview

The plugin lets a Supernote user mark a piece of handwriting (e.g. a function
or variable name written while doing maths / pseudocode) as a named **symbol
definition**, later insert **references** to that symbol elsewhere in the
note, jump from a reference back to its definition, and rename a symbol so
that the definition and every reference update together.

The note keeps a **symbol table**: one entry per defined symbol, each with a
name, its definition location, and the locations of all its references.

## Core operations

### Define symbol
**Trigger**: user lassoes handwriting representing a symbol name (e.g.
"my_function") and presses **Define Symbol**.

**Outcome**:
- The lassoed strokes are registered as a new symbol's definition in the
  symbol table (name derived via `recognizeElements`, see Open questions).
- The definition is marked visually as a definition (e.g. thicker stroke).
- The symbol becomes available for use everywhere in the note.

### Use a defined symbol (insert a reference)
**Trigger**: user presses the plugin's **Use Defined Symbol** button (sidebar
/ toolbar, not lasso-dependent), picks a symbol from a list of all symbols
defined in the file.

**Outcome**:
- A copy of the symbol's definition content is inserted into the current
  page at a fixed position; the user then lasso-drags it into place.
- The inserted copy is marked visually as a reference (e.g. underlined).
- The symbol table records this new location as one of the symbol's
  references.

### Go to definition
**Trigger** (two paths):
- Navigation: the user **taps** the reference — every reference is a native
  stroke link whose underline doubles as the reference marking and whose
  destination is the definition's page (the SDK offers no page-navigation
  API, so navigation rides on the device's own link mechanism).
- Highlight: the user lassoes a reference (the lasso is expanded to cover
  the symbol's full content, see Open questions) and presses **Go to
  Definition**.

**Outcome**:
- On button press, a temporary light-grey outline is placed around the
  definition on its page immediately, and the plugin reports which page the
  definition is on. When the user then taps the link (or flips to that
  page), the highlight is already visible on arrival.
- The highlight disappears at the next pen touch on the definition's page.
- Enhancement (if validated on-device): a direct tap on the reference link
  also triggers the highlight, without pressing the button first.

### Rename symbol
**Trigger**: user writes the new name by hand somewhere on the page, then
lassoes the symbol's **definition together with the freshly written
new-name strokes** and presses **Rename Symbol**. The non-definition
strokes in the selection are the new name (their text is recognized for the
symbol table).

**Outcome**:
- The definition's content is replaced with the new name.
- Every reference to the symbol, on any page, is replaced with the new name
  too.
- The symbol table entry is updated (new name, same id, same reference
  locations).

## Persistence requirements

**Hard requirement**, as for every Supernote plugin: state must survive the
device being powered off, the app restarting, or the page being reloaded
between operations. After power-on, the user must be able to define, use, go
to, or rename a symbol without the plugin losing track of:

- the symbol table (every symbol's name, definition location, reference
  locations),
- which on-page elements are definitions vs. references, and which symbol
  they belong to.

All of this must live in element `userData` and/or the element list itself —
no state may live only in JS memory across operations. (See
`supernote-plugin-template`'s `SDK_DOC.md` for the established
`userData`-tagging pattern this plugin should follow.)

## Data model (sketch — refine during implementation)

- A note-level **symbol table** element (one per note), holding a JSON list of
  symbols: `{ id, name, definition: {page, nums[]}, references: [{page,
  nums[]}] }`.
- Definition and reference elements tagged with a prefix carrying the symbol
  `id` (e.g. `SD_DEF:<id>`, `SD_REF:<id>`), analogous to collapse_expand's
  `CE_PART:`/`CE_MASK:` tagging.
- Visual marking (thicker stroke for definitions, underline for references)
  needs a concrete mechanism — likely modifying `stroke.thickness`/`penType`
  for definitions and adding an underline geometry/stroke for references.

## Scope decisions (confirmed 2026-06-12)

- Symbols are scoped to a single `.note` file: a symbol defined in one note
  is only listed and usable inside that note.
- v1 symbol content is **handwritten strokes only**; pictures, text boxes
  and geometry in a Define selection are ignored (with a notice).
- Deleting a definition or reference by hand (eraser, lasso-delete) cannot
  be intercepted by a plugin. Defined behaviour: references to a deleted
  definition become inert ink; the next plugin operation that notices the
  loss warns the user (e.g. "Symbol 'foo': definition deleted, 3 references
  remain") and cleans up the symbol table.
- Known v1 limitation: inserting/deleting pages shifts page numbers, so an
  existing reference link can jump to the wrong page until the plugin
  detects the shift (self-heal or rename), at which point it auto-repairs
  the affected links.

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
   can register several buttons with distinct ids. It's unconfirmed whether
   the lasso toolbar can show **three** plugin buttons ("Define Symbol", "Go
   to Definition", "Rename Symbol") simultaneously, or whether the UI limits
   this. *Decision:* spike three buttons on-device first; if the toolbar
   won't show all three, fall back to the proven collapse_expand pattern —
   **one** lasso-toolbar button that dispatches based on what's selected
   (plain handwriting → define; a reference → go-to-definition; a definition
   plus fresh handwriting → rename). Either way a sidebar button hosts "Use
   Defined Symbol".

3. **Recognizing a symbol's name from handwriting.** `PluginCommAPI.
   recognizeElements(elements, size)` returns recognized text for a set of
   elements — this looks sufficient to turn "my_function" handwriting into
   the string shown in the symbol picker. Needs on-device validation of
   accuracy/latency for short identifier-like text.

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
