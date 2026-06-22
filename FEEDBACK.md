# Feedback for Ratta (r/Supernote_dev)

Terse, paste-ready notes for the plugin-preview thread. Two formats only — a
one-line doc request, or a bug as numbered repro steps + `expected:` / `observed:`.

---

doc of `PluginFileAPI.getElements` is unclear on which element types are returned. Proposal: document that only STROKE elements (type 0) appear in the result; TEXT (500), LINK (600), GEO (700), and PICTURE (200) elements are not included. This is non-obvious and breaks any design that stores plugin state in a non-stroke carrier element.
