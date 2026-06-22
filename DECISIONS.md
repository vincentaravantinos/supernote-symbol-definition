# Architectural Decisions

A log of significant, non-obvious design choices and the alternatives that were
rejected. This is the *why* behind the architecture — distinct from CHANGES.md
(*what* changed) and SDK_DOC.md (*what the SDK does*).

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
