# Symbol Definition

A Supernote plugin (`sn-plugin-lib`) for handwritten maths / pseudocode notes:
define a named symbol from handwriting, insert references to it elsewhere,
jump back to its definition, and rename it everywhere at once.

See `SPEC.md` for the behaviour specification and `CLAUDE.md` for the
development processes.

Bootstrapped from `supernote-plugin-template`.

Build with `./buildPlugin.sh` (bundles the RN JS, packages `PluginConfig.json`
+ assets into a `.snplg`, and pushes it to a connected device via adb).
