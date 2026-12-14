# Changes

## Unreleased

- Fixed: tapping a reference near its right end could jump to the term
  without showing the spotlight.
- Changed: recreating an orphaned term now asks with clearer wording —
  it says the term is an orphan and that the recreated term goes in the
  middle of the page.
- Fixed: tapping an orphaned reference a second time could add a second
  ⚠ marker beside it. Each orphaned reference now gets exactly one ⚠,
  always in the same place — including a reference you copy-pasted by
  hand, whose copy gets its own.
- Fixed: tapping a reference sometimes did nothing beyond the jump —
  no spotlight, and for a deleted term no "This term no longer exists"
  message or ⚠ marker.
- Fixed: pressing **Terms** (or **Term Operations**) with a reference or
  a term lying under the button could also trigger that reference — a
  jump, a spotlight, or "This term no longer exists" — instead of just
  the button.
- Fixed: after redefining a term, its preview in the Terms list could
  show the ≝ marker, miss strokes, or show only a dot. It now shows
  exactly the term's ink — or, if the tablet won't allow a clean
  picture (new ink written right into the ≝), the term's name as text.
- **Repair terms** now also gives a term its ink preview back in the
  Terms list when it went missing.
- Fixed: after inserting or deleting a page, tapping a reference on a
  later page could navigate without showing the spotlight.
- Picking an entry in the Find usages or Find orphans list now also
  spotlights that reference on its page.
- Fixed: an operation could stay stuck on "Working…" forever when the
  tablet didn't finish reloading the note; it now carries on.
- Fixed: redefining a term could occasionally make a reference on the
  term's own page disappear.
- Fixed: references could lose their link (underline and tap-to-jump) after
  redefining a term, recovering one, or copy-pasting a reference. Every
  link is now checked after it's written and retried if needed.
- **Repair terms** now also gives every reference that lost its link a
  working link again, and brings back references that had slipped off
  the page.
- Fixed: references crept a little on every redefine and could end up past
  the page edge, where they couldn't be seen or tapped.
- **One lasso button, "Term Operations"**, replaces "(Re)Define Term",
  "Assign Definition" and "Find Usages". It does what fits your selection:
  plain handwriting is defined right away; with a term in the selection,
  you pick from the options that apply (redefine, assign or detach its
  definition, find usages).
- **One toolbar button, "Terms"**, replaces "Insert Reference", "Find
  Orphans" and "Repair Terms". It opens the term picker as before; **Find
  orphans** and **Repair terms** are buttons below the list. The picker
  now also opens in a note with no terms yet.
- New: **Detach definition** — the definition's ink stays on the page as
  ordinary writing. No confirmation needed anymore.
- To shrink a term, select the strokes to keep (with or without erasing
  the others by hand first) and choose "Redefine (keep only selected
  strokes)".
- **Find Orphans** and **Find Usages** now show their results in a pop-up
  list instead of adding a report page to your note. Each entry shows the
  reference with the writing around it; tap it to go to that page.
- Reopening a list is instant. It shows when it was last updated, and
  **Refresh** rescans the note. Recovering an orphan, inserting a
  reference or redefining a term updates the lists automatically.
- Report pages created by earlier versions are left untouched — delete
  them by hand if you no longer need them.
- Fixed: a reference on the page you're on could end up without its
  underline and tap-to-jump — after inserting it, or after redefining its
  term.
- Fixed: on some references the ⚠ orphan marker appeared above and to
  the right of the reference instead of next to it, and tapping such a
  reference didn't respond. Markers already placed in the wrong spot stay
  where they are — erase them by hand.
- Fixed: tapping the plugin's pop-ups with the pen (e.g. Cancel or a term
  in Insert Reference) could leave a small dot on the page underneath.
- Fixed: recovering an orphaned term removed the links from its
  references — their writing stayed, but no longer led anywhere. They now
  point at the recovered term.
- Fixed: right after defining a term, tapping it sometimes did nothing
  until you left the page and came back.
- Fixed: tapping a reference sometimes didn't take you to its term until
  you reopened the note. The plugin now goes there itself when that
  happens.

## v1.0.1

- Works with Supernote's new plugin permission system (Chauvet
  3.29.44 / 2.26.41 and later). The plugin asks for permission to read
  and edit your note the first time it needs it. If you cancel, or go to
  Settings instead, the action is simply cancelled — try it again once
  you've granted access. Permissions you grant or remove in Settings take
  effect right away, without restarting the plugin.

## v1.0.0

First release. TermDefinition lets you mark handwriting — a word,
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
