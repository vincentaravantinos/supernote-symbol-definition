# Symbol Definition

A Supernote plugin (`sn-plugin-lib`) for handwritten maths / pseudocode notes:
define a named symbol from handwriting, insert references to it elsewhere,
jump back to its definition, and rename it everywhere at once.

See `SPEC.md` for the behaviour specification and `CLAUDE.md` for the
development processes.

Bootstrapped from `supernote-plugin-template`.

Build with `./buildPlugin.sh` (bundles the RN JS, packages `PluginConfig.json`
+ assets into a `.snplg`, and pushes it to a connected device via adb).

## Copying note files

The plugin keeps its own record of each note's symbols and references in a
file separate from the note itself. If you duplicate a note file directly
(e.g. through the device's file manager) rather than through Supernote's
own note-duplication feature, the copy has no such record yet.

The first time the plugin is used on the copy, it detects this and rebuilds
its record by scanning the copy's own content — you'll see a message
reporting how many symbols were recovered. This is automatic and doesn't
lose any symbols or references, but on a note with a lot of defined
symbols it can take noticeably longer than a normal operation. This only
happens once per copy.
