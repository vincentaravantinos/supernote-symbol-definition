> [!IMPORTANT]
> **This plugin has moved to [supernote-plugins](https://github.com/vincentaravantinos/supernote-plugins/tree/main/supernote-symbol-definition).**
> Development continues there, and new versions will be published on
> [its releases page](https://github.com/vincentaravantinos/supernote-plugins/releases), tagged `supernote-symbol-definition-vX.Y.Z`.
> Versions released up to December 2026 stay available here.

# TermDefinition

A Supernote plugin for handwritten notes: mark a word, phrase, or
math/code notation as a **term**, insert references to it anywhere else
in the note, jump back to it with a tap, and rename it — every
reference updates automatically.

## Installing

1. Download `term_definition.snplg` (see the latest [Release](../../releases)).
2. On the device: **Settings → Apps → Plugins → Add Plugin**, pick the
   downloaded file, **Install**.

The plugin needs permission to read, edit, and delete content in your
notes. It asks the first time it needs it.

## Using it

### Define and reference terms
- Lasso any handwriting and press **(Re)Define Term** to turn it into a
  term. A ≝ marker and underline appear next to it, and it becomes
  available everywhere in the note.
- Press **Insert Reference** to pick any defined term from a preview
  picker and insert a copy of its ink, underlined, at the current page.
  Tapping a reference jumps straight to its term, with a spotlight
  highlighting it on arrival.
- Tapping a term's own ink directly shows the same spotlight, without
  navigating anywhere, since you're already there.

### Redefine a term
- Lasso a term's ≝ marker together with new ink (freshly written,
  some/all of the old ink kept, or a mix) and press **(Re)Define Term**
  again to change what a term looks like. Every reference across the
  whole note updates to match — this can take a while on a big note
  with many references.

### Assign a definition
- Lasso a term's ≝ marker together with explanatory ink and press
  **Assign Definition** to attach a definition, kept distinct from the
  term's own identifying ink. Tapping a reference or the term itself
  spotlights both the term and its definition together. Redefining a
  term's own ink never disturbs its assigned definition, or vice versa.

### Orphaned references
- If a term's ink is erased by hand, its remaining references become
  "orphaned." Tapping one explains that the term no longer exists and
  marks it with a ⚠.
- **Find Orphans** scans the whole note at once, marks every orphan,
  and generates a report page grouped by term (with an ink preview per
  group) — tap any entry to jump straight to it.
- Lasso one of an orphaned term's own references and press
  **(Re)Define Term** to recover it: recreates the term from a copy of
  that reference's own ink, instead of requiring anything to be drawn
  from scratch, and clears every reference's orphan status at once.

### Find usages
- Lasso a term's own ink (with or without its ≝ marker) and press
  **Find Usages** to generate a report of every reference to it across
  the note, with one tappable entry per usage.

### Keeping navigation correct
- Moving a term or reference to a different page — by cutting and
  pasting, or by inserting/deleting pages elsewhere — doesn't break
  navigation. The plugin re-anchors by the ink's own identity rather
  than a stored page number, correcting stale navigation the next time
  any operation scans the note.
- **Repair Terms** forces that recheck on demand, instead of waiting
  for it to happen as a side effect of some other operation — use it
  if something looks stale or a tap didn't do what you expected.

### Persistence
- Definitions and references survive restarts and device power-off.

## Copying note files

The plugin keeps its own record of each note's terms and references in
a file separate from the note itself. If you duplicate a note file
directly (e.g. through the device's file manager) rather than through
Supernote's own note-duplication feature, the copy has no such record
yet.

The first time the plugin is used on the copy, it detects this and
rebuilds its record by scanning the copy's own content — you'll see a
message reporting how many terms were recovered. This is automatic and
doesn't lose any terms or references, but on a note with a lot of
defined terms it can take noticeably longer than a normal operation,
and inserting a fresh reference on the copy right after won't look
right until that rebuild has happened. This only happens once per copy.

## Known limitations

See `CHANGES.md`'s Limitations section for the current release's known
rough edges (performance, occasional stale state — Repair Terms or
deactivating/reactivating the plugin generally clears it up).

---

See `SPEC.md` for the behaviour specification and `CLAUDE.md` for the
development processes.

Bootstrapped from `supernote-plugin-template`.

Build with `./buildPlugin.sh` (bundles the RN JS, packages `PluginConfig.json`
+ assets into a `.snplg`, and pushes it to a connected device via adb).
