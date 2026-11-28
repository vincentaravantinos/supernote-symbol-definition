# Changes

## Unreleased

- Works with Supernote's new plugin permission system (Chauvet
  3.29.44 / 2.26.41 and later). The plugin asks for permission to read
  and edit your note the first time it needs it. If you cancel, or go to
  Settings instead, the action is simply cancelled — try it again once
  you've granted access. Permissions you grant or remove in Settings take
  effect right away, without restarting the plugin.

## v1.0.0

First release. Term Definition lets you mark handwriting — a word,
phrase, or math/code notation — as a term, reference it anywhere else in
the note, jump back to it with a tap, and keep every reference in sync
when the term changes. See README for the full feature walkthrough.

### Limitations
- Overall it can be pretty slow.
- Clearly we are pushing the limits of the plugin system here, there
  are many multi-page changes, many async modifications and interactions.
- Meaning it can often be a bit buggy. To fix misbehavior: try the
  **Repair Terms** button, or activate/deactivate the plugin (and worst
  case restart the device, but so far never was needed for me).
