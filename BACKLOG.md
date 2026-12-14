# Backlog

## Open

| ID                      | Type | Status  | Summary                                                                                                          |
|-------------------------|------|---------|------------------------------------------------------------------------------------------------------------------|
| [B-015](BUGS/B-015.md)  | Bug  | Parked  | Orphan report false-positive orphans (streak-limit hypothesis weakened by non-repro, symptom 2 already fixed)    |
| [B-027](BUGS/B-027.md)  | Bug  | Parked  | Native crash (std::out_of_range SIGABRT) — 8 recurrences, generic native-side defect, mitigated not eliminated   |
| [B-031](BUGS/B-031.md)  | Bug  | Parked  | Symbol preview sometimes crops a border stroke (native lasso capture, no plugin-side lever)                      |
| [B-044](BUGS/B-044.md)  | Bug  | Parked  | No highlight outline after tapping a reference (TC-003 regression)                                               |
| [B-049](BUGS/B-049.md)  | Bug  | Parked  | Generate Orphan Report fails to create report content (TC-009, many groups)                                      |
| [B-050](BUGS/B-050.md)  | Bug  | Parked  | Native SIGSEGV in librecgnition.so during handwriting/area-selection activity                                    |
| [B-063](BUGS/B-063.md)  | Bug  | Parked  | Ink stays disabled after dismissing a spotlight while a different app was in the foreground (closePluginView ruled out) |
| [B-065](BUGS/B-065.md)  | Bug  | Parked  | Two plugin view transitions landing close together (from one tap firing two reactions) can wedge ink permanently |
| [B-066](BUGS/B-066.md)  | Bug  | Parked  | Tapping a reference after recovery+hand-move navigates to the pre-recovery page, not the recovery page           |
| [B-089](BUGS/B-089.md)  | Bug  | Parked  | After a page insert/delete, the Terms list shows a term without its preview (TC-033)                             |
| [CR-031](CRS/CR-031.md) | CR   | Logged  | Broaden REQ-091 to allow text boxes as a symbol's identifying ink                                                |
| [CR-047](CRS/CR-047.md) | CR   | Logged  | Audit write-success-lies / alert-suppression / reloadFile-hang patterns from collapse_expand (see COLLAPSE_EXPAND_FINDINGS.md) |
| [CR-049](CRS/CR-049.md) | CR   | Logged  | Share the fake SDK world model across plugins via the template (after the release) |
| [CR-050](CRS/CR-050.md) | CR   | Logged  | Record automated test results as evidence (report per run + last_result on verification entries) |
| [CR-052](CRS/CR-052.md) | CR   | Logged  | Navigate references ourselves instead of native links (after the release) |
| [CR-056](CRS/CR-056.md) | CR   | Logged  | Shorten the manual test run: fold repeated observations, automate logic-only cases |
| [CR-062](CRS/CR-062.md) | CR   | Logged  | Navigate straight to a moved term instead of asking for a second tap |
| [CR-063](CRS/CR-063.md) | CR   | Logged  | When a term has moved, repair all its references, not just the tapped one |

---

## Closed

| ID                      | Type | Status | Summary                                                                                    |
|-------------------------|------|--------|--------------------------------------------------------------------------------------------|
| [B-094](BUGS/B-094.md)  | Bug  | Fixed  | Tapping a reference navigates but shows no spotlight — tap missed the plugin's own hit area (TC-022) |
| [CR-061](CRS/CR-061.md) | CR   | Done   | Clearer wording for the recreate-orphan confirmation                                       |
| [B-093](BUGS/B-093.md)  | Bug  | Fixed  | Tapping an already-marked orphaned reference again added a second ⚠ marker (TC-020)        |
| [B-092](BUGS/B-092.md)  | Bug  | Fixed  | Tapping a reference sometimes got no reaction beyond the jump (no spotlight / orphan message, TC-020) |
| [B-091](BUGS/B-091.md)  | Bug  | Fixed  | A button press over a reference could also make the reference react (jump, spotlight, "term no longer exists") |
| [CR-060](CRS/CR-060.md) | CR   | Done   | Repair terms restores a term's missing preview |
| [B-090](BUGS/B-090.md)  | Bug  | Fixed  | After a redefine, a term's preview could show the ≝, miss strokes, or show only a dot (TC-008) |
| [B-088](BUGS/B-088.md)  | Bug  | Fixed  | After inserting a page, tapping a reference on a later page gave no spotlight |
| [CR-059](CRS/CR-059.md) | CR   | Done   | Tapping a usage/orphan in the list spotlights that reference on its page |
| [CR-053](CRS/CR-053.md) | CR   | Done   | Test runner captures logcat and hands a failure straight to Claude |
| [B-087](BUGS/B-087.md)  | Bug  | Fixed  | A redefine could make a reference on the term's own page vanish |
| [B-086](BUGS/B-086.md)  | Bug  | Fixed  | An operation could stay stuck on "Working…" (reloadFile hang) |
| [B-085](BUGS/B-085.md)  | Bug  | Fixed  | After a redefine, references on another page lost their links |
| [CR-058](CRS/CR-058.md) | CR   | Done   | One shared reference-link writer; Repair terms rebuilds lost links |
| [CR-057](CRS/CR-057.md) | CR   | Superseded | Folded into CR-058 |
| [CR-045](CRS/CR-045.md) | CR   | Superseded | Folded into CR-058 |
| [B-083](BUGS/B-083.md)  | Bug  | Fixed  | Shrinking a term after erasing strokes by hand offered no redefine |
| [B-084](BUGS/B-084.md)  | Bug  | Fixed  | After a redefine, one reference got the new ink but no link (TC-031) |
| [B-074](BUGS/B-074.md)  | Bug  | Fixed  | Freshly inserted reference sometimes had no link (same cause as B-084) |
| [B-082](BUGS/B-082.md)  | Bug  | Fixed  | With many terms, the Terms picker's buttons spilled out of the pop-up |
| [B-081](BUGS/B-081.md)  | Bug  | Closed | The term picker scrolls the wrong way — not a bug (same as native lists) |
| [CR-055](CRS/CR-055.md) | CR   | Done   | One "Terms" toolbar button: the picker, with Find orphans and Repair terms |
| [CR-054](CRS/CR-054.md) | CR   | Done   | One "Term Operations" lasso button for all selection actions |
| [B-060](BUGS/B-060.md)  | Bug  | Fixed  | Tapping a reference sometimes never navigated — worked around: the plugin jumps itself |
| [B-080](BUGS/B-080.md)  | Bug  | Fixed  | Tapping a just-defined term showed no spotlight (TC-007) |
| [CR-051](CRS/CR-051.md) | CR   | Done   | Interleave expected results with test steps (format + runner) |
| [B-079](BUGS/B-079.md)  | Bug  | Fixed  | Recovering an orphaned term removed the links from all its references |
| [B-078](BUGS/B-078.md)  | Bug  | Fixed  | Pen tap on Insert Reference picker (and sometimes Find Orphans list) leaves a stray dot |
| [CR-048](CRS/CR-048.md) | CR   | Done   | Automated test infrastructure (Jest + fake SDK) and first verification arguments |
| [B-077](BUGS/B-077.md)  | Bug  | Fixed  | Some orphans' ⚠ marker (and list entry) sit above/right of the reference |
| [CR-001](CRS/CR-001.md) | CR   | Done   | Orphan and usages reports as a cached, navigable pop-up list instead of generated note pages                         |
| [B-076](BUGS/B-076.md)  | Bug  | Fixed  | Insert Reference can't find a term's own definition on another page — Ratta-side `userData` bug |
| [CR-046](CRS/CR-046.md) | CR   | Done   | Adapt to Chauvet 3.29.43/2.26.40 Beta plugin-permission system; bump sn-plugin-lib             |
| [B-019](BUGS/B-019.md)  | Bug  | Fixed  | No highlight on arrival after tapping a reference link                                     |
| [B-032](BUGS/B-032.md)  | Bug  | Fixed  | A stuck, resumed go-to-definition tap corrupts whatever operation runs concurrently        |
| [B-034](BUGS/B-034.md)  | Bug  | Fixed  | Orphan warning groups by symbol, not reference instance — misses most refs on a page       |
| [B-035](BUGS/B-035.md)  | Bug  | Fixed  | Orphan report undercounts a symbol's references; preview looks wrong (working as designed) |
| [B-036](BUGS/B-036.md)  | Bug  | Fixed  | Pen tap on a native dialog's OK button leaves a stray ink mark                             |
| [B-037](BUGS/B-037.md)  | Bug  | Fixed  | Define/Rename's result message doesn't appear on success (working as designed, not a bug)  |
| [B-061](BUGS/B-061.md)  | Bug  | Fixed  | Recovered orphan symbol — old definition content could carry over if left on a different page |
| [B-062](BUGS/B-062.md)  | Bug  | Fixed  | "Definition moved" repair message looped forever on every tap instead of fixing navigation |
| [CR-003](CRS/CR-003.md) | CR   | Done   | Remove the stale orphan report page when no orphans remain                                 |
| [CR-005](CRS/CR-005.md) | CR   | Done   | Prefix the busy indicator with the plugin name                                             |
| [CR-006](CRS/CR-006.md) | CR   | Done   | Disambiguate copy-pasted references instead of merging them                                |
| [CR-007](CRS/CR-007.md) | CR   | Done   | Reduce plugin operation latency (redundant reads + per-page batching)                      |
| [CR-008](CRS/CR-008.md) | CR   | Done   | Split compound TEST_CASES.md expected conditions into per-check pass/fail                  |
| [B-038](BUGS/B-038.md)  | Bug  | Fixed  | Definitions incorrectly marked "missing" and wiped from the table; Use Symbol then hangs   |
| [B-039](BUGS/B-039.md)  | Bug  | Fixed  | Busy-guard self-heal (90s) can let a second long operation run concurrently with the first |
| [CR-009](CRS/CR-009.md) | CR   | Done   | Avoid redundant work disambiguating multiple copy-pasted duplicates of the same reference  |
| [B-040](BUGS/B-040.md)  | Bug  | Fixed  | Orphan report shows nothing when even one group is too tall to fit                         |
| [B-041](BUGS/B-041.md)  | Bug  | Fixed  | scanTags treats genuine end-of-note as inconclusive on almost every normal note            |
| [B-042](BUGS/B-042.md)  | Bug  | Fixed  | Orphan report/warnings collapse un-disambiguated copy-pasted duplicates into one entry     |
| [B-043](BUGS/B-043.md)  | Bug  | Fixed  | Orphan report preview combines every un-disambiguated duplicate's ink into one image       |
| [CR-002](CRS/CR-002.md) | CR   | Done   | "Find Usages" — report of every usage of a symbol                                          |
| [B-046](BUGS/B-046.md)  | Bug  | Fixed  | Redefine can skip a cross-page copy-pasted duplicate not yet disambiguated                 |
| [B-047](BUGS/B-047.md)  | Bug  | Fixed  | "Find Usages" can undercount a cross-page copy-pasted duplicate not yet disambiguated       |
| [B-048](BUGS/B-048.md)  | Bug  | Fixed  | Duplicating a definition (copy-paste) leaves two copies sharing one identity, silently      |
| [CR-004](CRS/CR-004.md) | CR   | Done   | Recover an orphaned symbol by lassoing one of its own references                            |
| [CR-011](CRS/CR-011.md) | CR   | Not pursued | Let the user tap where a newly inserted symbol/definition should go                    |
| [CR-012](CRS/CR-012.md) | CR   | Not pursued | Place newly inserted symbols/definitions below existing content instead of a fixed spot |
| [CR-013](CRS/CR-013.md) | CR   | Done   | Center newly inserted symbols/definitions on the page instead of near the top-right         |
| [CR-014](CRS/CR-014.md) | CR   | Done   | Formalize the missing-table recovery behavior (requirement, test case, manual note)         |
| [CR-015](CRS/CR-015.md) | CR   | Done   | Repair a reference's stale navigation target after its definition moves pages               |
| [CR-018](CRS/CR-018.md) | CR   | Done   | Render the go-to-definition highlight as a plugin-view overlay, not note geometry           |
| [B-051](BUGS/B-051.md)  | Bug  | Fixed  | A defPage past the note's total page count never recovers (permanently inconclusive)        |
| [CR-019](CRS/CR-019.md) | CR   | Done   | Drop tap-triggered orphan marking; only report/tapped-orphan add a marker                   |
| [CR-020](CRS/CR-020.md) | CR   | Done   | Spotlight-style highlight instead of a frame around the definition                          |
| [CR-017](CRS/CR-017.md) | CR   | Done   | Show progress information during long-running operations                                   |
| [CR-022](CRS/CR-022.md) | CR   | Done   | Rename "Use Symbol" button to "Refer to Symbol"                                             |
| [CR-023](CRS/CR-023.md) | CR   | Done   | Rename "Generate Orphan Report" button to "Find Orphans"                                    |
| [CR-024](CRS/CR-024.md) | CR   | Done   | Rename "Define/Rename Symbol" button to "(Re)Define Symbol"                                 |
| [CR-016](CRS/CR-016.md) | CR   | Not pursued | Offer a cancel option for operations running longer than 20s                            |
| [CR-010](CRS/CR-010.md) | CR   | Not pursued | Drive go-to-definition navigation ourselves instead of relying on the native Link       |
| [B-053](BUGS/B-053.md)  | Bug  | Fixed  | "(Re)Define Symbol" on a two-symbol selection merges ink instead of refusing                |
| [B-054](BUGS/B-054.md)  | Bug  | Fixed  | Tap-on-def (REQ-109) doesn't always show the spotlight, notably after orphan recovery       |
| [B-055](BUGS/B-055.md)  | Bug  | Not a bug | Tap right after redefine+cut/paste shows "no longer exists" instead of live repair       |
| [CR-027](CRS/CR-027.md) | CR   | Done   | Rename "Assign Definition to Symbol" button to "Assign Definition"                          |
| [CR-025](CRS/CR-025.md) | CR   | Done   | Separate a symbol's definition from its name; spotlight both on reference/symbol tap        |
| [CR-028](CRS/CR-028.md) | CR   | Done   | Live-repair a reference's stale navigation target at tap time, not just on scan             |
| [CR-029](CRS/CR-029.md) | CR   | Done   | Add lateral spacing between a symbol's ink and its ≝ marker                                 |
| [B-052](BUGS/B-052.md)  | Bug  | Fixed  | A tap intercepted by native UI (app switch) is treated as "definition missing"              |
| [B-045](BUGS/B-045.md)  | Bug  | Fixed  | "No orphaned references found." result message doesn't appear                               |
| [B-057](BUGS/B-057.md)  | Bug  | Fixed  | Defining a symbol from a text-box selection freezes the plugin (TC-012)                     |
| [CR-032](CRS/CR-032.md) | CR   | Done   | Reject (not silently ignore) a Define selection mixing strokes with a non-stroke element    |
| [B-058](BUGS/B-058.md)  | Bug  | Not a bug | Progress indicator undercounts total pages ("page N of M" caps below real page count)    |
| [B-059](BUGS/B-059.md)  | Bug  | Fixed  | run-tests.js skips ahead/entirely when a TC's recorded checks count doesn't match expected  |
| [CR-035](CRS/CR-035.md) | CR   | Done   | Stop treating a deleted symbol's leftover definition content as still belonging to it   |
| [CR-037](CRS/CR-037.md) | CR   | Reverted | Auto-lasso a plugin-inserted element right after insertion (broke native tap-navigation, see B-067) |
| [B-067](BUGS/B-067.md)  | Bug  | Fixed  | CR-037's auto-lasso broke native tap-navigation on the element left selected               |
| [CR-039](CRS/CR-039.md) | CR   | Done   | Find Usages' progress text should detail per-reference progress, not just page-scan progress |
| [CR-036](CRS/CR-036.md) | CR   | Done   | Rename "symbol"/"definition content" terminology to "term"/"definition" throughout      |
| [CR-040](CRS/CR-040.md) | CR   | Not pursued | Widen reference underlines a little (SDK ignores Link width for category=1)        |
| [CR-041](CRS/CR-041.md) | CR   | Done   | Widen reference underlines via an extra invisible padding stroke in controlTrailNums |
| [B-068](BUGS/B-068.md)  | Bug  | Fixed  | "Repair Terms" (CR-038) didn't clear the stale tap-hit cache — old spot reacted, new spot didn't |
| [B-069](BUGS/B-069.md)  | Bug  | Fixed  | "Repair Terms" could say "nothing needed repairing" even when it just fixed stale tap detection  |
| [CR-038](CRS/CR-038.md) | CR   | Done   | "Repair Terms" — manual toolbar button to trigger a full self-heal scan on demand                 |
| [B-064](BUGS/B-064.md)  | Bug  | Fixed  | A tap-triggered spotlight could clobber an open picker/dialog, wedging ink permanently             |
| [B-033](BUGS/B-033.md)  | Bug  | Not a bug | No ⚠ orphan warning on settled tap after swipe-arrival — superseded by CR-019's redesign        |
| [B-030](BUGS/B-030.md)  | Bug  | Fixed  | "Generate Orphan Report" hung — removeNotePage never returned (no-orphans path)                   |
| [CR-033](CRS/CR-033.md) | CR   | Done   | Rename "Refer to Symbol" button to "New Symbol Reference"                              |
| [CR-034](CRS/CR-034.md) | CR   | Done   | Reword redefine's "page X of Y" progress text so Y's meaning is unambiguous            |
| [CR-030](CRS/CR-030.md) | CR   | Done   | Report generation's per-reference progress text should name which reference          |
| [CR-021](CRS/CR-021.md) | CR   | Done   | "Busy — please wait." notice dismisses itself instead of requiring an OK tap            |
| [CR-026](CRS/CR-026.md) | CR   | Not pursued | Self-heal a symbol's definition content when its ink relocates to a different page |
| [B-070](BUGS/B-070.md)  | Bug  | Fixed  | A tap right after a plugin operation closes could silently do nothing — no message, no fast fail                 |
| [CR-042](CRS/CR-042.md) | CR   | Done   | Extend CR-041's reference-underline padding dot to the redefine/rename rebuild path                               |
| [CR-043](CRS/CR-043.md) | CR   | Done   | Rename "New Term Reference" button to "Insert Reference"                                                          |
| [B-071](BUGS/B-071.md)  | Bug  | Fixed  | A hung native getCurrentPageNum() call could permanently wedge every tap; orphan-tap message only showed once per symbol |
| [B-072](BUGS/B-072.md)  | Bug  | Fixed  | CR-041's padding dot lands in a visibly different spot across repeated insertions of the same term                |
| [B-073](BUGS/B-073.md)  | Bug  | Fixed  | Reference padding dot barely widens the underline for a narrow symbol (width-scaled offset too small)           |
| [B-075](BUGS/B-075.md)  | Bug  | Fixed  | (Re)Define Term does nothing on Chauvet 2.26.40 Beta — requestPermission needs uses-permissions declared |
