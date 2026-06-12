# Symbol Definition

A Supernote plugin (`sn-plugin-lib`) for handwritten maths / pseudocode notes:
define a named symbol from handwriting, insert references to it elsewhere,
jump back to its definition, and rename it everywhere at once.

See `SPEC.md` for the behaviour specification (including open SDK feasibility
questions to validate before implementation) and `AGENT.md` for the
development workflow.

Bootstrapped from `supernote-plugin-template`.

Build with `./buildPlugin.sh` (bundles the RN JS, packages `PluginConfig.json`
+ assets into a `.snplg`, and pushes it to a connected device via adb).
