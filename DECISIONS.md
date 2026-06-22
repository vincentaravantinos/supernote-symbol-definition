# Architectural Decisions

A log of significant, non-obvious design choices and the alternatives that were
rejected. This is the *why* behind the architecture — distinct from CHANGES.md
(*what* changed) and SDK_DOC.md (*what the SDK does*).

---

## 2026-06-22 — Go to definition via finger-tap only; no lasso-button secondary path

**Decision**: the only "go to definition" trigger is a finger-tap on a
reference link (detected via the motion listener). No lasso-button secondary
path ("Go to Definition" button) was shipped.

**Alternatives rejected**:
- *Lasso SD_REF + button*: implemented and confirmed working, but discarded
  as redundant. The native stroke link already navigates on tap; the highlight
  fires concurrently via the motion listener. Adding a button just for the
  highlight is unnecessary complexity.

**Consequence**: two lasso-toolbar buttons instead of three (Define Symbol,
Rename Symbol). The motion listener + refRectCache handles the highlight path
entirely.

---

## 2026-06-22 — Symbol table stored as a tagged STROKE, not a TEXT element

**Decision**: the symbol table carrier element on page 0 is a STROKE (type 0),
not a TEXT element (type 500).

**Alternatives rejected**:
- *TEXT element*: attempted first; `PluginFileAPI.getElements` does not return
  TEXT elements (only STROKE type 0 appears in results). A TEXT carrier is
  silently invisible to every table read.

**Consequence**: the carrier is a single-point white stroke at EMR origin —
visually invisible but findable by `getElements`. The `classifySelection`
function guards against accidentally treating it as user content.

---

## 2026-06-22 — Symbols are purely visual; no OCR name extraction

**Decision**: symbols carry no text name. The internal `SD_DEF:<id>` tag stores
only the ID. The symbol picker shows ink previews; users recognise their own
handwriting. `recognizeElements` is not called during Define or Redefine.

**Alternatives rejected**:
- *OCR-derived name at Define time*: `recognizeElements` returned unreliable
  results for short identifier-like handwriting (e.g. returned `"an"` for a
  test sample), with a ~2.4 s latency penalty. Even accurate OCR would require
  a confirm step since misrecognitions silently corrupt the symbol table.
- *User-typed name via a text field*: no keyboard/text-input API exists in the
  plugin SDK.

**Consequence**: the symbol table `SymbolRecord` has no `name` field. The
picker (Phase 3) must show visual ink previews rather than a text list. The
"Rename" button is more accurately a "Redefine" — it replaces ink content, not
a name string.
