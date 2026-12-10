# Term Definition Plugin — Specification

## Overview

The plugin lets a Supernote user mark a piece of handwriting (e.g. a function
or variable name written while doing maths / pseudocode, or a word or phrase
defined in plain prose) as a **term**, later insert **references** to that
term elsewhere in the note, jump from a reference back to it, and rename a
term so that it and every reference update together. There is no text
recognition involved, it is all ink-based (by design).

Terms are purely visual — identified by the ink itself, not by any
recognised text name. The user recognises their own handwriting in the picker.

## Core operations

### The Term Operations button
**Trigger**: user lassoes something and presses **Term Operations** — the
plugin's only lasso-toolbar button. Defining, redefining, assigning a
definition, recovering an orphaned term and finding usages all start
here; which of them apply depends on what is lassoed.

**Outcome**:
- **REQ-350**: The plugin adds exactly one button to the lasso toolbar,
  **Term Operations**.
- **REQ-360**: If exactly one operation applies to the selection,
  pressing Term Operations performs it directly, without asking which.
- **REQ-370**: If several operations apply, pressing Term Operations
  shows a pop-up listing them.
- **REQ-380**: Choosing an operation in that pop-up performs it.
- **REQ-385**: When a reference or a term's ink lies under the Term
  Operations button, pressing the button doesn't also make that
  reference or term react (no navigation, no spotlight, no message
  about it).
- **REQ-390**: The pop-up can be closed without choosing, leaving the
  note unchanged.
- **REQ-400**: Plain handwriting, with no ink belonging to an existing
  term, applies one operation: define a term.
- **REQ-410**: A selection that includes a term — its ≝ marker, its own
  ink or its definition — applies find usages.
- **REQ-420**: If that selection also includes new ink — handwriting
  that is none of the term's marker, own ink or definition — redefining
  the term applies too.
- **REQ-423**: If the selection includes some or all of the term's own
  ink and no new ink, redefining the term applies too — so that strokes
  left out, or already erased by hand, are dropped from the term.
- **REQ-426**: That choice (REQ-423) says it keeps only the selected
  strokes — e.g. "Redefine (keep only selected strokes)".
- **REQ-430**: If the selection includes the term's ≝ marker together
  with new ink, assigning a definition applies too.
- **REQ-433**: If the selection includes the term's ≝ marker together
  with part of its definition, assigning a definition applies too.
- **REQ-440**: If the selection includes the term's ≝ marker, no new ink
  and none of its definition, and the term has a definition, detaching
  the definition applies too — the choice is labelled "Detach
  definition".
- **REQ-450**: A selection of orphaned references applies one operation:
  recover the orphaned term — which asks the user to confirm before
  changing anything (REQ-096).

### Define a term
**Trigger**: user lassoes plain handwriting — nothing tagged as an existing
term's ≝ marker or term ink — and presses **Term Operations** (REQ-400).

**Outcome**:
- **REQ-010**: The lassoed strokes become a new term, identified
  purely by its ink — no text name is extracted or shown anywhere in the
  plugin's UI.
- **REQ-011**: A ≝ marker appears immediately to the right of the
  term's ink, vertically centered relative to it.
- **REQ-012**: The term's ink is underlined. The ≝
  marker is the sole way to tell a term (underline + ≝) apart from a
  reference (underlined link).
- **REQ-013**: The term becomes available for use (the Terms picker)
  everywhere in the note.

### The Terms button
**Trigger**: user presses **Terms** — the plugin's only toolbar button
(not lasso-dependent).

**Outcome**:
- **REQ-460**: The plugin adds exactly one button to the toolbar,
  **Terms**.
- **REQ-470**: Pressing Terms opens the term picker (REQ-020).
- **REQ-480**: The picker has a **Find orphans** button, which runs
  "Inspect orphaned references".
- **REQ-490**: The picker has a **Repair terms** button, which runs
  "Repair terms".
- **REQ-500**: With no terms defined, the picker opens anyway and says
  so in place of the list.
- **REQ-505**: When a reference or a term's ink lies under the Terms
  button, pressing Terms doesn't also make that reference or term
  react (no navigation, no spotlight, no message
  about it).

### Use a term (insert a reference)
**Trigger**: user presses **Terms** (REQ-470) and picks a term from the
list of all terms defined in the file.

**Outcome**:
- **REQ-020**: The picker shows a visual preview of each defined term's
  ink. The user taps one to insert it.
- **REQ-021**: A copy of the term's own ink is inserted
  centered on the current page (the user can still lasso-drag it to
  place it as desired).
- **REQ-022**: The inserted copy is underlined, and tapping it navigates to
  the term's page. References do not carry a ≝ annotation.
- **REQ-023**: A reference created any other way than pressing "Insert
  Reference" — e.g. copying and pasting an already-inserted
  reference's ink — is recognized as a new, independent reference by the
  time the user next interacts with the plugin. It is not silently
  merged with the reference it was copied from.
- **REQ-024**: Once recognized as independent (REQ-023), a
  copy-pasted duplicate is included on its own in orphan detection and
  the orphan list — not merged with the original's count or preview.
- **REQ-025**: Opening the picker (REQ-020) takes no more than a few
  seconds for a note with a handful of defined terms.
- **REQ-031**: A "Working…" indicator is shown for the duration of any
  plugin operation, including a normal tap-to-navigate — without
  feedback, even a near-instant completion is indistinguishable from a
  stuck/broken plugin. For a fast operation this is just a brief flash;
  for one that takes longer (e.g. opening the picker, scanning for
  orphaned references, or REQ-130's check when it runs) it stays up for the
  duration, following REQ-104 like any other scan.
- **REQ-103**: If the user presses a button while another operation is
  genuinely still running, a brief "Busy — please wait." notice tells
  them so and then goes away on its own — the user isn't required to
  tap anything to dismiss it.
- **REQ-104**: While an operation works its way through the note's
  pages — whether scanning them or writing changes to them, and
  regardless of which specific step of the operation that is — the
  "Working…" indicator (REQ-031) reflects which page is currently
  being handled and how many there are in total, instead of a single
  static message for the operation's entire duration. If an operation
  has more than one such step in sequence, each one is reflected in
  turn as it becomes the current bottleneck, not just the first. Where
  a page itself involves handling several references one at a time,
  the indicator reflects that too — which reference, out of how many
  on that page — not just the page-level count.

### Go to a term
**Trigger**: the user **finger-taps** a reference. No button or lasso interaction is required.

**Outcome**:
- **REQ-030**: The app navigates to the page holding the referenced term.
- **REQ-032**: A temporary "spotlight" (so-called "highlight") appears
  when the user arrives on that page — visible immediately, with no
  extra touch — dimming the rest of the screen and leaving only the
  term's own area clear, with a thin outline around it.
- **REQ-033**: Tapping anywhere on the screen while the highlight is
  showing dismisses it, instead of that tap reaching the note
  underneath.
- **REQ-034**: While the highlight is showing, no other plugin
  operation can be started — including pressing a sidebar or
  lasso-toolbar button — since the highlight captures every tap
  (REQ-033) before it can reach anything else. The user must dismiss
  it first, as its own separate tap, before a different operation's
  button press registers.
- **REQ-035**: If the term is confirmed to be exactly where expected
  but navigation cannot be confirmed to have landed on its page, the
  user is told to try repairing the plugin's tracking, or deactivating
  and reactivating the plugin, instead of nothing happening — a plain
  retry is not reliable enough on its own to suggest here.
- **REQ-108**: If the term has a definition assigned ("Assign a
  definition to a term"), that definition's own area is included in the
  spotlight (REQ-032) as its own separate clear window, alongside the
  term's own ink — not merged into one combined area.

### Inspect a term's own definition (automatic, per-tap)
**Trigger**: user finger-taps a term's own ink directly — not a
reference to it.

**Outcome**:
- **REQ-109**: The same spotlight described under "Go to a term"
  (REQ-032/REQ-108) appears immediately, without navigating anywhere
  (the user is already on the page).
- **REQ-110**: If the term has no definition assigned, the
  spotlight still appears on just the term's own ink (no second
  window) — the same feedback the user would get tapping a reference
  to that term.

### Reference navigation stays correct after a term moves (automatic)
**Trigger**: any plugin operation that scans the note's content for
terms and references, for whatever reason.

**Outcome**:
- **REQ-101**: If a term has moved to a different page
  since a reference to it was created (e.g. the user cut the term's ink
  and pasted it elsewhere by hand), a reference whose navigation target
  is found to be stale during such a scan is corrected so that tapping
  it navigates to the term's current page, not the page it used
  to be on.
- **REQ-102**: This correction is not guaranteed to happen the instant
  the term moves — it takes effect the next time a scan covering
  that reference runs, for any reason, or when the reference itself is
  tapped (REQ-130).

### Reference navigation target repaired at tap time (automatic)
**Trigger**: user finger-taps a reference (REQ-030) and the term is
not found at the page the reference's navigation currently targets.

**Outcome**:
- **REQ-130**: Before concluding the term is gone, the plugin
  checks whether that term exists elsewhere in the note.
- **REQ-131**: If the term is found elsewhere, the reference's
  navigation target is corrected the same way REQ-101 describes —
  instead of REQ-053's orphan-marking outcome applying.
- **REQ-132**: If navigation is confirmed to have landed on the page the
  term used to be on, the user is told directly: the term
  has moved, the reference has been repaired to point to its current
  page, and they need to tap it again to get there.
- **REQ-133**: If navigation cannot be confirmed to have landed on that
  page, the same "moved and repaired, tap again" message (REQ-132)
  applies without the claim about the page currently shown, mirroring
  REQ-120's caveat.
- **REQ-134**: If the plugin cannot determine whether the term
  exists elsewhere either — as opposed to confirming it does — nothing
  observable happens: no repair, no orphan marker, no message, mirroring
  REQ-121.

### Redefine a term
**Trigger**: the user lassoes *any strokes* that include the term's ≝
marker, own ink or definition, presses **Term Operations**, and (when
offered a choice, REQ-420) chooses to redefine. Beyond the marker, the
lasso may include some or
all of the former term's own strokes (to extend or partially keep the old
ink), none of them (if erased by hand first), or a mix of both — as long as
the marker is selected, the plugin treats it as a redefinition. That means
the user can, for instance, erase the old term's ink by hand first
(leaving only the ≝ marker in place), write the new ink where the old ink
was, then lasso the ≝ marker together with the new ink.

**Outcome**:
- **REQ-040**: The plugin tells "define" from "redefine" apart by whether
  the lassoed selection contains ink tagged as belonging to a term that
  still exists somewhere in the note (REQ-142) — its ≝
  marker, its own name ink, or its assigned definition (CR-025).
  If any of these is present, the selection is treated as a redefinition
  of that term; if not, the selection defines a fresh term (see
  "Define a term" above).
- **REQ-118**: If the lassoed selection contains ink already tagged as
  belonging to more than one distinct term, redefining is refused with
  a message asking the user to lasso one term's ink at a time — instead
  of merging ink from multiple terms into one redefinition.
- **REQ-041**: If none of the former term's own strokes are in the
  selection (erased by hand first), the new term's ink is exactly
  the newly written ink.
- **REQ-042**: If some or all of the former term's own strokes are
  in the selection alongside new ink, the new term's ink includes
  those reused strokes too, combined with the new ink — nothing the user
  re-selects is discarded.
- **REQ-117**: When redefining, every non-marker stroke in the selection
  becomes the new term's ink (REQ-041/042), except the term's own
  definition (CR-025) — if swept into the selection, it is left
  untouched rather than becoming part of the new name ink.
- **REQ-044**: Every reference to the term, on any page, is replaced
  with the ink corresponding to the new term.
- **REQ-045**: The term's underline (REQ-012) is replaced to
  match the new ink's size — never left over from the old ink.
- **REQ-046**: The links of references
  (REQ-022) are rebuilt in place to match the new ink's size, on every
  page they appear on — not just the page the redefine was performed on.
- **REQ-047**: Redefining a term (REQ-044) with a handful of
  references completes within roughly ten to fifteen seconds, not
  minutes.
- **REQ-049**: After a redefine, every reference lies entirely within its
  page — if the new ink would stick out past an edge, the reference is
  shifted just enough to stay on the page.
- **REQ-048**: If more than one physical copy of the same term's own ink
  exists (e.g. from copy-pasting it), redefining that term
  is refused with a message telling the user to delete all but one
  copy first, instead of guessing which copy is authoritative.

### Assign a definition to a term
**Trigger**: user lassoes ink together with an existing term's ≝
marker, presses **Term Operations** and chooses to assign a definition
(REQ-430, REQ-433). The lassoed ink may be freshly drawn, a previously-assigned definition the
user wants to keep (in full or in part), or a mix of both.

**Outcome**:
- **REQ-105**: The lassoed non-marker ink becomes that term's
  *definition* — a concept distinct from the term's own ink
  (its name, used to identify it and shown wherever it's referenced).
  The term's own ink stays unaffected and is excluded from the new
  definition even if part of it is included in the selection
  alongside the marker.
- **REQ-106**: If the term already had a definition assigned,
  assigning a new one replaces it — a term has at most one
  definition at a time.
- **REQ-107**: Redefining a term's own ink does
  not remove or change its already-assigned definition.
- **REQ-111**: If the selection contains ≝ markers belonging to more
  than one distinct term, the operation is refused with a message
  asking the user to select one term's marker at a time.
- **REQ-119**: Detaching a term's definition (REQ-440) leaves
  the ink itself on the page — only its status as that term's
  definition is removed. The user can still see and reuse those
  strokes afterward as ordinary handwriting (e.g. lasso them again for
  an unrelated purpose).
- **REQ-115**: If the selection includes some or all of the term's
  previously-assigned definition, alongside or instead of new
  ink, the new definition includes those reselected strokes
  too — nothing the user re-selects is discarded.
- **REQ-113**: If more than one physical copy of the term's own ink
  exists (e.g. from copy-pasting it), the operation is
  refused with the same message redefining already gives in
  that situation (REQ-048), instead of guessing which copy is
  authoritative.
- **REQ-114**: If a term with a definition assigned later
  becomes orphaned and is recovered ("Recover an orphaned term"),
  that definition is not carried over to the newly-recreated
  term — recovery only recreates the term's own ink, same as
  before this feature existed.

### Recover an orphaned term
**Trigger**: user lassoes a single orphaned reference — a reference whose
term currently doesn't exist — and presses **Term Operations** (REQ-450).
No new ink is needed.

**Outcome**:
- **REQ-094**: If the lasso contains references to more than one
  distinct term, the operation is refused with a message asking the
  user to select references to only one term at a time.
- **REQ-095**: If the single referenced term still exists (i.e. it
  isn't actually orphaned), nothing is created or
  changed — the user is told this is a reference, not something
  Term Operations can act on directly, and pointed at tapping it
  to jump to the term instead.
- **REQ-096**: Otherwise, before creating anything the user is shown an
  explanation of what is about to happen and must confirm — declining
  leaves everything unchanged.
- **REQ-097**: Confirming recreates the term from a
  copy of the lassoed reference's own ink, instead of requiring the
  user to draw anything new.
- **REQ-098**: The recreated term is placed centered on the page, the
  same placement rule a freshly inserted reference uses (REQ-021).
- **REQ-099**: Every reference to that term — including the one used
  as the source — stops being orphaned: its ⚠ marker is removed, since
  the term exists again.
- **REQ-340**: Every reference to that term — including the one used
  as the source — goes to the recreated term when tapped.

### Orphaned references (automatic, per-tap)
**Trigger**: the user finger-taps directly on an orphaned reference's own
ink (a reference whose term currently doesn't exist).

**Outcome**:
- **REQ-050**: A ⚠ marker is inserted next to the orphaned reference.
- **REQ-051**: Only the tapped reference is marked — other orphaned
  references on the same page, even ones referencing the same term,
  are not marked as a side effect of this tap.
- **REQ-052**: A reference already marked isn't marked again by a
  repeat tap.
- **REQ-053**: If the user taps a reference expecting to go to its
  term (REQ-030) and the term is confirmed not to exist
  anywhere in the note — not just at the page the reference used to
  point to (REQ-130/REQ-131 rule out a move first) — the reference is
  marked as orphaned the same way REQ-050 describes, instead of the tap
  silently doing nothing.
- **REQ-054**: If navigation is confirmed to have landed on the page
  the term used to be on (this cannot be prevented — REQ-030's
  navigation isn't driven by the plugin), the user is told this
  directly with a message on arrival: the term no longer exists,
  and they've been taken to where it used to be.
- **REQ-120**: If navigation cannot be confirmed to have landed on that
  page (e.g. the tap was also caught by something else, such as a
  nearby on-screen button, and the app ended up elsewhere), the same
  "term no longer exists" determination (REQ-053) still applies
  if confirmed, but the message omits the claim about where the user
  was taken, since that isn't known to be true.
- **REQ-055**: Tapping a reference that's already recognized as
  orphaned (e.g. from an earlier tap, or a scan for orphaned references) also shows a
  message explaining the term no longer exists, the same as the first
  time it was discovered — instead of only silently placing the ⚠
  marker, or doing nothing further if it was already marked.
- **REQ-121**: If the plugin cannot determine whether the term
  still exists at all — as opposed to confirming it's gone — nothing
  observable happens: no orphan marker, no message. The tap is treated
  as if it had no effect, rather than guessing.

### Inspect orphaned references (manual, note-wide)
**Trigger**: user presses **Terms**, then **Find orphans** in the picker
(REQ-480).

**Outcome**:
- REQ-031 (see "Use a term" above) also applies here: the scan
  can take a noticeable moment on a large note, so a "Working…" indicator
  is shown for its duration.
- **REQ-060**: The plugin scans the whole note (every page) for
  references whose term no longer exists — not just the current
  page, regardless of whether the automatic on-page warning (REQ-050) has
  already fired for it.
- **REQ-061**: Every orphan the scan finds gets its ⚠ marker inserted
  immediately, on its own page, the same way the automatic on-page
  trigger would (REQ-050) — the user doesn't have to separately visit and
  tap each page to reveal it.
- The orphaned references found are shown as a result list (see
  "Result lists" below).
- **REQ-063**: Orphaned references are grouped by term; each group
  starts with a small ink preview of that term, so the user can
  recognize which term is gone the same way they'd recognize it in the
  Terms picker.
- **REQ-270**: If the scan finds no orphaned references, the list says so
  ("No orphaned references.") instead of appearing empty.
- **REQ-310**: After an orphaned term is recovered, it no longer appears
  in the orphan list the next time the list is shown, without the user
  pressing Refresh.

### Find usages
**Trigger**: user lassoes a term — its ≝ marker, own ink or definition —
presses **Term Operations** and, when offered a choice, chooses to find
usages (REQ-410).

**Outcome**:
- **REQ-070**: The plugin scans the whole note (every page) for every
  reference to that specific term — not just orphaned ones, and not
  limited to the current page.
- REQ-031 (see "Use a term" above) also applies here: the scan
  can take a noticeable moment on a large note, so a "Working…" indicator
  is shown for its duration.
- The usages found are shown as a result list (see "Result lists"
  below).
- **REQ-072**: The list starts with a small ink preview of the
  term's own ink, so the user can confirm which term the
  list is about.
- **REQ-076**: If the term has no usages at all, the list says so
  ("No usages found for this term.") instead of appearing empty.
- **REQ-320**: After a reference to a term is inserted, the term's usages
  list includes it the next time the list is shown, without the user
  pressing Refresh.
- **REQ-330**: After a term is redefined, the term's usages list shows its
  references with their new ink the next time the list is shown, without
  the user pressing Refresh.
- **REQ-078**: If more than one physical copy of the same term's own ink
  exists, finding its usages is refused with the same message
  as redefining (REQ-048), instead of guessing which copy is
  authoritative.

### Result lists (orphans and usages)
A result list is either the list of orphaned references (Find orphans)
or the list of a term's usages (Find Usages).

- **REQ-210**: The results are shown in a pop-up list.
- **REQ-064**: Each reference in the list is one tappable entry,
  labeled with its page number.
- **REQ-300**: Each entry shows the reference together with what's
  written to its left and right on its page.
- **REQ-065**: Tapping an entry closes the list and opens the page
  containing that reference.
- **REQ-280**: On that page, the reference the entry stands for is shown
  with the same temporary spotlight a term gets (REQ-032).
- **REQ-220**: The list can be closed without choosing an entry, leaving
  the user on the page they were on.
- **REQ-240**: Requesting the same result list again in the same note —
  the orphan list, or the usages of the same term — without the plugin
  having been restarted, shows it within about a second.
- **REQ-250**: The list shows how long ago its results were gathered
  (e.g. "updated 5 min ago").
- **REQ-260**: The list has a Refresh button that scans the whole note
  again and shows the updated results.

### Repair terms (manual, note-wide)
**Trigger**: user presses **Terms**, then **Repair terms** in the picker
(REQ-490).

**Outcome**:
- **REQ-160**: The plugin re-checks every term's and every reference's
  current location across the whole note, correcting any that have
  moved — the same correction that otherwise only happens as a side
  effect of some other operation (REQ-101/102) — without requiring the
  user to perform an unrelated operation just to trigger it.
- **REQ-162**: Every reference that shows its term's ink but no longer
  has a link (no underline, tapping it does nothing) has a working link
  to its term again afterwards.
- **REQ-163**: Every reference lying partly or entirely outside its page
  is moved back onto it, by the smallest shift that brings it fully
  inside.
- **REQ-164**: Every term still in the note shows its ink preview in the
  Terms list afterwards.
- **REQ-161**: A message confirms the recheck has completed.

## Persistence requirements

- **REQ-080** (**Hard requirement**, as for every Supernote plugin): state
  must survive the device being powered off, the app restarting, or the
  page being reloaded between operations. After power-on, the user must
  be able to define, use, go to, or rename a term without the plugin
  losing track of which on-page elements are terms vs. references,
  and which term they belong to.
- **REQ-100**: When the plugin performs an operation on a note it has no
  prior record for — including a note that is itself a copy of a note
  that already had defined terms and references — it must not assume
  the note has no terms. It must first check the note's own content
  for existing terms and references and, if any are found,
  restore them and inform the user how many terms were recovered
  before proceeding. This check runs once per note; after that, its
  record for the note is up to date and no further check is needed
  unless the plugin loses track of the note again.

## Plugin permissions

- **REQ-170**: Before performing an operation that needs permission the
  plugin does not already have, the plugin requests that permission from
  the user rather than attempting the operation and letting it fail.
- **REQ-180**: If the user does not grant a requested permission, the
  operation that needed it is cancelled, and the plugin remains fully
  usable afterward — no stuck or unresponsive state.
- **REQ-200**: A permission the user grants in the device settings takes
  effect on the plugin's next operation, without restarting the plugin.

## Scope decisions (confirmed 2026-06-12)

- **REQ-090**: Terms are scoped to a single `.note` file: a term
  defined in one note is only listed and usable inside that note.
- **REQ-091**: v1 term content is **handwritten strokes only** —
  pictures, text boxes, and geometry are never part of a term's
  identifying ink.
- **REQ-140**: If a Define selection contains only non-stroke elements
  (no handwritten strokes at all), the operation is refused, telling the
  user to lasso handwriting instead.
- **REQ-141**: If a Define selection mixes handwritten strokes with a
  non-stroke element, the operation is refused outright — telling the
  user why — instead of proceeding using only the strokes.
- **REQ-142**: Ink that used to be a term's own name ink, ≝ marker, or
  assigned definition stops counting as belonging to that term,
  for Define/Redefine/Assign Definition purposes, once that term no
  longer exists anywhere in the note. From that point on
  it is treated exactly like ordinary, untagged handwriting — it can be
  lassoed to define a brand-new term, redefine a different term, or
  be assigned as a definition to a different term.
- Deleting a term or one of its references by hand (eraser,
  lasso-delete) cannot be intercepted by the plugin. If a term is
  deleted this way, its remaining references become orphaned (see
  "Orphaned references" above). If a reference is deleted this way, it
  simply disappears like any other ink.
- **REQ-092**: Inserting or deleting a page elsewhere in the note does
  not cause an existing term or reference to be mistaken for
  deleted — the term is still listed and its references still navigate
  to it correctly.
- **REQ-093**: Cutting and pasting a term's or reference's ink onto
  a different page does not cause it to be mistaken for deleted either —
  same guarantee as REQ-092, for this other way content can end up on a
  different page.
