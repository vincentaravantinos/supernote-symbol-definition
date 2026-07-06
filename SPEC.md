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
**Trigger**: user lassoes handwriting and presses **Define Symbol**.

**Outcome**:
- The lassoed strokes are registered as a new symbol's definition in the
  symbol table (identified by an internal ID; no text name is extracted).
- A ≜ text element is inserted near the upper-right corner of the
  definition's bounding box as the visual marker. It carries the tag
  `SD_DEFMARK:<id>` in `userData`.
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
- The inserted copy is marked visually as a reference in two ways:
  - an underline via a native stroke link whose destination is the
    definition's page;
  - a ≜ TEXT element (`SD_DEFMARK:<id>`) at the upper-right corner of the
    reference's bounding box.
- The combination of ≜ + underline link distinguishes a reference from a
  definition (which has ≜ alone, no link).
- The symbol table records this new location as one of the symbol's
  references.

**Known limitation**: the ≜ TEXT element cannot be included in the stroke
link's `controlTrailNums` (SDK constraint: only STROKE elements are accepted).
It is positioned at the upper-right of the bounding box so a lasso-delete of
the reference area will typically capture and remove it, but this is not
guaranteed. Same behaviour as the ≜ on definitions.

### Go to definition
**Trigger**: the user **finger-taps** a reference. Every reference is a
native stroke link whose underline doubles as the reference marking and
whose destination is the definition's page (the SDK offers no
page-navigation API, so navigation rides on the device's own link
mechanism). No button or lasso interaction is required.

**Outcome**:
- The plugin detects the finger tap via the motion listener and fires a
  highlight concurrently with the native link jump.
- A temporary light-grey outline appears around the definition when the
  user arrives on that page — visible immediately, with no extra touch.
- The highlight is swept before the next plugin operation on that page.

### Redefine symbol
**Trigger**: user writes replacement handwriting somewhere on the page, then
lassoes the symbol's **definition together with the new strokes** and presses
**Rename Symbol**.

**Outcome**:
- The definition's ink is replaced with the new (untagged) strokes from the
  selection.
- Every reference to the symbol, on any page, is replaced with the new ink
  too.
- The old ≜ annotation (SD_DEFMARK) on the definition is deleted; a new one
  is placed at the upper-right corner of the new definition's bounding box.
- Each reference's ≜ annotation is also replaced: the old one is deleted and
  a new one is placed at the upper-right corner of the re-inserted reference's
  bounding box.
- The symbol table entry is updated (same id, same reference locations).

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
- `SD_DEFMARK:<id>` — a TEXT element inserted near the upper-right corner of
  the definition bounding box, displaying ≜.
- Visual marking: definitions use the ≜ TEXT annotation; references use an
  underline stroke link targeting the definition page.

## Scope decisions (confirmed 2026-06-12)

- Symbols are scoped to a single `.note` file: a symbol defined in one note
  is only listed and usable inside that note.
- v1 symbol content is **handwritten strokes only**; pictures, text boxes
  and geometry in a Define selection are ignored (with a notice).
- Deleting a definition or reference by hand (eraser, lasso-delete) cannot
  be intercepted by a plugin. Defined behaviour: references to a deleted
  definition become inert ink; the next plugin operation that notices the
  loss warns the user (e.g. "Symbol 'foo': definition deleted, 3 references
  remain as inert ink") and cleans up the symbol table.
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
