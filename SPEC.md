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
  page at the chosen location.
- The inserted copy is marked visually as a reference (e.g. underlined).
- The symbol table records this new location as one of the symbol's
  references.

### Go to definition
**Trigger**: user lassoes a reference to a symbol (the lasso is expanded to
cover the symbol's full content, see Open questions) and presses **Go to
Definition**.

**Outcome**:
- The view moves to the page containing the symbol's definition.
- The definition is highlighted (e.g. temporary light-grey overlay).

### Rename symbol
**Trigger**: user lassoes a symbol's **definition** (lasso expanded to the
symbol's full content) and presses **Rename Symbol**, then supplies the new
name.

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

## Constraints / open scope questions for the architect-challenge

- Single note vs. cross-note symbols: v1 should probably scope the symbol
  table to a single `.note` file, like collapse_expand scopes sections to a
  single page. Confirm before implementing "use defined symbol" across files.
- What happens if a referenced symbol is deleted, or its definition lassoed
  and deleted directly (not via Rename)? Needs a defined behaviour (e.g.
  references become inert, or deletion is blocked while references exist).

## Open questions / SDK feasibility risks (to validate before implementation)

These came out of a first pass over `sn-plugin-lib` 0.1.43's type definitions
and should be validated on-device before committing to a design:

1. **"Go to definition" page navigation.** No API in `PluginCommAPI` /
   `PluginNoteAPI` / `PluginDocAPI` / `PluginManager` changes the user's
   current page or view. Use case 2 step 6 ("it brings me to page 1") may not
   be implementable as literally specified. Possible fallback: instead of
   navigating, show the definition (text + a preview image via
   `generateLayerPreviewImage`/`generateLassoPreview`) in the plugin's own
   view (`showPluginView`).

2. **Multiple plugin buttons.** `registerButtonRes`/`PluginManager.
   registerButton` (type 1 sidebar, 2 lasso toolbar, 3 doc-selection toolbar)
   can register several buttons with distinct ids. It's unconfirmed whether
   the lasso toolbar can show **three** plugin buttons ("Define Symbol", "Go
   to Definition", "Rename Symbol") simultaneously, or whether the UI limits
   this. Fallback (proven by collapse_expand): **one** lasso-toolbar button
   that dispatches based on what's selected (a definition → offer
   rename/nothing; a reference → go-to-definition; plain handwriting → define
   symbol).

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

5. **Rename input UI ("draw new strokes in a window").** No ink-capture API
   was found for a plugin-rendered drawing canvas — `showPluginView` renders
   a normal React Native view, not a stroke-capture surface. Likely
   alternative: ask the user to write the new name somewhere on the page,
   then lasso *both* the symbol and the new handwriting and press **Rename
   Symbol**, using the freshly-lassoed strokes as the new name (no modal
   drawing window needed).

6. **Cross-page edits.** `getElements` / `insertElements` / `deleteElements`
   / `modifyElements` all take an explicit `page` argument — editing a
   different page's elements while the user is viewing another page is
   supported at the data layer. This de-risks rename-propagation and
   reference-insertion across pages.
