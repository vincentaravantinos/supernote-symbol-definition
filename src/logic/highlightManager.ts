import {PixelRatio} from 'react-native';
import {reloadNote} from './reload';
import {PluginCommAPI, PluginManager} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {PageSize} from '../model/types';
import {serializeStroke, strokesBoundingBoxEMR, emrBboxToScreenRect, getPageSizeOrDefault} from '../utils/elementSerializer';
import {resolveSymbolElementsOnPage, resolveSymbolElementsOnPageChecked, sweepHLOnPage} from './resolve';
import {showHighlight, cancelPending, setIdle, HighlightRect} from './pickerBridge';
import type {ScreenRect} from './resultLists';

// ---- tight poll (no setTimeout) -------------------------------------------

// B-071: getCurrentPageNum() can hang indefinitely (never resolve, not
// even reject) rather than fail fast — confirmed on-device: one hung
// call left pollForPage's await stuck forever, which meant its caller's
// _highlightInFlight guard never cleared, silently wedging every tap
// after that until the plugin was restarted. Same class of protection
// getElementsTimeout (symbolTable.ts) already has for getElements, for
// the identical reason — applied here too, not previously.
function getCurrentPageNumTimeout(): Promise<any> {
  return Promise.race([
    PluginCommAPI.getCurrentPageNum(),
    new Promise<{success: false}>(resolve => setTimeout(() => resolve({success: false}), 10000)),
  ]);
}

// B-052: reports whether it actually landed, instead of swallowing a
// timeout into a bare warning — callers need to know this to decide
// whether a highlight/message can honestly reference "this page."
//
// B-070: maxPolls dropped from 300 to 5 after 16 labeled on-device runs
// (10 pass, 5 fail) showed a clean binary split with no middle ground —
// every pass matched on the very first check (i=0, 6-26ms), every fail
// never matched at all within the full 300-iteration budget. Waiting
// longer never turned a fail into a pass; it only made the eventual
// "gave up" outcome arrive several seconds later than necessary. This
// does not explain *why* native's navigation sometimes never fires at
// all — that's still open (see BUGS/B-070.md) — it only stops wasting
// time waiting on something that was never going to arrive.
// After a programmatic jumpToPage the page takes longer to land than after a
// link tap (CR-059 on-device: gave up after 40 ms, the page came later) —
// those callers check up to ~2 s. No timer between checks: JS timers don't
// fire while the tablet is idle (SDK_DOC.md §6) — a timed pause stalled the
// loop until the next touch (s1r28). Each check is ~8 ms of IPC.
const JUMP_POLLS = 300;

async function pollForPage(targetPage: number, maxPolls = 5): Promise<boolean> {
  // [B-070] unambiguous timing/outcome facts — avoids inferring this from
  // native IPC log noise, which proved too indirect to read reliably.
  const startedAt = Date.now();
  for (let i = 0; i < maxPolls; i++) {
    const res: any = await getCurrentPageNumTimeout();
    if (res?.success && res.result === targetPage) {
      console.log(`${LOG} [B-070] pollForPage: succeeded at i=${i} elapsedMs=${Date.now() - startedAt} target=${targetPage}`);
      return true;
    }
  }
  console.warn(`${LOG} [B-070] pollForPage: gave up after ${maxPolls} polls elapsedMs=${Date.now() - startedAt} (target=${targetPage})`);
  return false;
}

// ---- highlight screen-rect computation (CR-018; CR-025: up to 2 rects) ------

type Rect = {left: number; top: number; width: number; height: number};

type RectResult = {status: 'found'; rect: Rect} | {status: 'missing'} | {status: 'inconclusive'};

// Resolves one tag kind's strokes for a symbol into a screen rect.
// 'inconclusive' (B-052) means the underlying read itself failed — the
// caller can't trust that as "not found." Shared by both windows CR-025
// spotlights: the symbol's own ink (['def', 'defm'], always expected)
// and its assigned definition content (['defcontent'], optional).
async function computeRectForKinds(
  filePath: string,
  page: number,
  symbolId: string,
  kinds: Array<'def' | 'defm' | 'defcontent'>,
  pageSize: PageSize,
): Promise<RectResult> {
  const {success, elements: tagged} = await resolveSymbolElementsOnPageChecked(filePath, page, symbolId, kinds as any);
  if (!success) return {status: 'inconclusive'};
  if (tagged.length === 0) return {status: 'missing'};
  const serialized = await Promise.all(tagged.map(te => serializeStroke(te.el)));
  const strokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  const emrBbox = strokesBoundingBoxEMR(strokes, pageSize);
  if (!emrBbox) return {status: 'missing'};

  // Convert EMR bbox to screen coords with generous padding.
  const PAD = 400; // EMR units
  const {left, top, right, bottom} = emrBboxToScreenRect(emrBbox, pageSize, PAD);
  // emrBboxToScreenRect's output is in the same raw-physical-pixel space as
  // pageSize (matches native rendering/hit-testing elsewhere) — but a React
  // Native View's left/top/width/height are interpreted in density-
  // independent pixels. Confirmed on-device: pageSize 1404x1872 vs RN's
  // own Dimensions.get('window') 993.98x1325.31, ratio ~1.4125, matching
  // PixelRatio.get(). Divide through so the overlay lines up with the note.
  return {status: 'found', rect: toOverlayRect({left, top, right, bottom})};
}

// Screen pixels → the spotlight overlay's units: a React Native View is laid
// out in density-independent pixels (PixelRatio.get(), ~1.41 on the A5X).
// Shared by a tapped term and a picked list entry (CR-059: the entry's
// pixel rect passed raw landed shifted right and down).
export function toOverlayRect(px: {left: number; top: number; right: number; bottom: number}, padPx = 0): HighlightRect {
  const dp = PixelRatio.get();
  return {
    left: (px.left - padPx) / dp,
    top: (px.top - padPx) / dp,
    width: (px.right - px.left + 2 * padPx) / dp,
    height: (px.bottom - px.top + 2 * padPx) / dp,
  };
}

// The term spotlight's 400-EMR margin, in screen px (400 × 1404/11864).
const ENTRY_PAD_PX = 47;

// The ≝ marker is a TEXT element, not a stroke — its position lives in
// textBox.textRect (already raw physical-px screen space, same as
// emrBboxToScreenRect's output — see buildDefMarkEl), not stroke points,
// so it can't go through computeRectForKinds' serializeStroke path.
async function computeMarkerRect(filePath: string, page: number, symbolId: string): Promise<Rect | null> {
  const tagged = await resolveSymbolElementsOnPage(filePath, page, symbolId, ['defmark']);
  const r = tagged[0]?.el?.textBox?.textRect;
  if (!r) return null;
  const dp = PixelRatio.get();
  return {
    left: r.left / dp,
    top: r.top / dp,
    width: (r.right - r.left) / dp,
    height: (r.bottom - r.top) / dp,
  };
}

function unionRect(a: Rect, b: Rect): Rect {
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  const right = Math.max(a.left + a.width, b.left + b.width);
  const bottom = Math.max(a.top + a.height, b.top + b.height);
  return {left, top, width: right - left, height: bottom - top};
}

type SpotlightResult = {status: 'found'; rects: Rect[]} | {status: 'missing'} | {status: 'inconclusive'};

// The symbol's own ink is required — 'missing'/'inconclusive' (B-052)
// propagate straight through. Definition content (CR-025) is optional:
// its own 'missing'/'inconclusive' both just mean "no content window",
// same as before this distinction existed (REQ-108/110). Both windows
// are widened to enclose the ≝ marker, so each spotlighted window
// visibly ties back to the symbol it belongs to.
async function computeSpotlightRects(
  filePath: string,
  page: number,
  symbolId: string,
): Promise<SpotlightResult> {
  const pageSize = await getPageSizeOrDefault(filePath, page);
  const nameResult = await computeRectForKinds(filePath, page, symbolId, ['def', 'defm'], pageSize);
  if (nameResult.status === 'inconclusive') {
    console.warn(`${LOG} [B-070] computeSpotlightRects: inconclusive (read failed) for ${symbolId} on page ${page}`);
    return {status: 'inconclusive'};
  }
  if (nameResult.status === 'missing') {
    console.warn(`${LOG} computeSpotlightRects: no def strokes for ${symbolId} on page ${page}`);
    return {status: 'missing'};
  }
  const markerRect = await computeMarkerRect(filePath, page, symbolId);
  const nameRectFull = markerRect ? unionRect(nameResult.rect, markerRect) : nameResult.rect;

  const contentResult = await computeRectForKinds(filePath, page, symbolId, ['defcontent'], pageSize);
  if (contentResult.status !== 'found') return {status: 'found', rects: [nameRectFull]};
  const contentRectFull = markerRect ? unionRect(contentResult.rect, markerRect) : contentResult.rect;
  return {status: 'found', rects: [nameRectFull, contentRectFull]};
}

// ---- navigate + show (CR-018: highlight is a plugin-view overlay, never
// written to the note — see DECISIONS.md for the race this generation
// counter guards against) --------------------------------------------------

let _hlGeneration = 0;

// Navigate to defPage and wait for arrival. Callers should release any busy
// token right after this returns — not so a button press can interrupt an
// actively-showing highlight (REQ-034: it can't, the overlay blocks all
// touches including native buttons, confirmed on-device), but so that if
// the view is later torn down without our JS knowing (e.g. screen sleep,
// B-039) and the user presses a button afterward, that press doesn't see a
// stale "Busy" state left over from this call.
// Returns whether it actually landed (B-052) — reloadFile/sweepHLOnPage
// still always run regardless, since they're harmless either way.
export async function navigateToDefinition(filePath: string, defPage: number): Promise<boolean> {
  console.log(`${LOG} navigateToDefinition: defPage=${defPage}`);
  let landed = await pollForPage(defPage);
  if (!landed) {
    // B-060: the host sometimes doesn't follow a link it knows about, even
    // with the tap inside it (cause unknown). Jump ourselves — with our
    // view closed, as jumpToPage requires (SDK_DOC.md §6) — then reopen it
    // for the spotlight.
    console.warn(`${LOG} navigateToDefinition: link didn't navigate — jumping to page ${defPage} (B-060)`);
    try { await PluginManager.closePluginView(); } catch {}
    const res: any = await PluginCommAPI.jumpToPage(defPage);
    if (!res?.success) console.error(`${LOG} navigateToDefinition: jumpToPage(${defPage}) failed`, res);
    landed = await pollForPage(defPage, JUMP_POLLS);
    try { await PluginManager.showPluginView(); } catch {}
  }
  console.log(`${LOG} [B-070] navigateToDefinition: pollForPage returned landed=${landed}, calling reloadFile next`);
  await reloadNote();
  // One-time cleanup of any leftover GEO highlight from before CR-018 —
  // nothing writes one going forward, so this only ever matters once per
  // page, for notes that already had a stale one from an older build.
  await sweepHLOnPage(filePath, defPage);
  console.log(`${LOG} [B-070] navigateToDefinition: returning landed=${landed}`);
  return landed;
}

// Shows the highlight overlay and awaits its dismissal (tap anywhere, or
// preemption via preemptPending()). Only closes the plugin view
// itself if nothing has preempted it since — a preempting operation owns its
// own view lifecycle (same race class as B-032/B-039).
//
// Returns a 4-way outcome instead of a boolean (B-052) — REQ-053/REQ-054: a
// caller whose cached "this reference is valid" expectation turns out
// stale (the definition isn't really there anymore) needs to know, so it
// can mark the reference as orphaned and tell the user, instead of
// leaving the tap looking like it did nothing. But that must only fire
// on a *confirmed* absence, not on a check that simply couldn't run (the
// original B-052 bug) — hence 'inconclusive'. `landed` (from
// navigateToDefinition) is passed in explicitly: even when the ink is
// confirmed present, a highlight can't be shown meaningfully if we're
// not confidently on the right page ('not-landed') — nothing here
// touches the view itself unless it actually shows ('shown'); the
// caller owns cleanup/messaging for every other outcome.
export async function showHighlightAndAwaitDismiss(
  filePath: string,
  defPage: number,
  symbolId: string,
  landed: boolean,
): Promise<'shown' | 'missing' | 'inconclusive' | 'not-landed'> {
  const myGen = ++_hlGeneration;
  const result = await computeSpotlightRects(filePath, defPage, symbolId);
  if (result.status === 'inconclusive') return 'inconclusive';
  if (result.status === 'missing') return 'missing';
  if (!landed) return 'not-landed';
  await showHighlight(result.rects);
  if (_hlGeneration === myGen) {
    setIdle();
    // B-063: dismiss-time closePluginView() may leave native's "disable
    // drawing under this view" flag stuck if the Notes app isn't
    // foreground when this resolves (e.g. dismissed by tapping inside a
    // different app that the spotlight rendered on top of).
    console.log(`${LOG} [B-063] showHighlightAndAwaitDismiss: closePluginView about to call`);
    try {
      await PluginManager.closePluginView();
      console.log(`${LOG} [B-063] showHighlightAndAwaitDismiss: closePluginView resolved ok`);
    } catch (e) {
      console.log(`${LOG} [B-063] showHighlightAndAwaitDismiss: closePluginView threw`, e);
    }
  }
  return 'shown';
}

// CR-025 (REQ-109/110): tapping a symbol's own ink directly, not a
// reference to it — no navigation (the user is already on the page), no
// busy/view-open choreography beyond what the caller already does. Same
// generation-guard shape as showHighlightAndAwaitDismiss; always shows
// once the symbol's own ink is found, falling back to just that one
// window when no definition content is assigned (REQ-110).
export async function showSymbolSpotlightAndAwaitDismiss(
  filePath: string,
  page: number,
  symbolId: string,
): Promise<boolean> {
  const myGen = ++_hlGeneration;
  const result = await computeSpotlightRects(filePath, page, symbolId);
  // B-052: this path has no orphan-marking side effect either way, so
  // 'missing' and 'inconclusive' are both just "don't show" here — same
  // as the old null case, no distinction needed.
  if (result.status !== 'found') return false;
  await spotlightRects(result.rects, myGen, 'showSymbolSpotlightAndAwaitDismiss');
  return true;
}

// Shows the spotlight and, once dismissed, closes the view — unless a newer
// operation has taken it over since (generation guard). Shared by a tapped
// term and a picked result-list entry (CR-059).
async function spotlightRects(rects: HighlightRect[], myGen: number, caller: string): Promise<void> {
  await showHighlight(rects);
  if (_hlGeneration === myGen) {
    setIdle();
    // B-063: dismiss-time closePluginView() may leave native's "disable
    // drawing under this view" flag stuck if the Notes app isn't
    // foreground when this resolves.
    console.log(`${LOG} [B-063] ${caller}: closePluginView about to call`);
    try {
      await PluginManager.closePluginView();
      console.log(`${LOG} [B-063] ${caller}: closePluginView resolved ok`);
    } catch (e) {
      console.log(`${LOG} [B-063] ${caller}: closePluginView threw`, e);
    }
  }
}

// CR-059 (REQ-280): open a result-list entry's page and spotlight that
// reference. jumpToPage needs the view closed (SDK_DOC.md §6); the view is
// reopened for the overlay. No arrival → no spotlight (same rule as a tap).
// Our own jump: view closed first (SDK_DOC.md §6), then wait for arrival.
// Leaves the view closed. Returns whether the page landed.
export async function jumpToPageAndWait(page: number, callerLabel: string): Promise<boolean> {
  try { await PluginManager.closePluginView(); } catch {}
  const res: any = await PluginCommAPI.jumpToPage(page);
  if (!res?.success) console.error(`${LOG} ${callerLabel}: jumpToPage(${page}) failed`, res);
  return pollForPage(page, JUMP_POLLS);
}

export async function jumpAndSpotlight(page: number, r: ScreenRect): Promise<boolean> {
  const myGen = ++_hlGeneration;
  if (!(await jumpToPageAndWait(page, 'jumpAndSpotlight'))) return false;
  try { await PluginManager.showPluginView(); } catch {}
  await spotlightRects([toOverlayRect(r, ENTRY_PAD_PX)], myGen, 'jumpAndSpotlight');
  return true;
}

// Called from toolbar button handlers (alongside cleanupOrphanedPicker).
// NOT reachable by a button press interrupting an actively-showing
// picker/message/confirm/highlight (REQ-034: the overlay blocks all
// touches once it's actually rendered, including this very button —
// confirmed on-device). Two scenarios where this *does* run instead:
// (1) B-039 — the native host tore down the plugin's view without
// telling our JS (confirmed mechanism: screen sleep/wake), orphaning
// whatever was pending; the next button press reaches normally, since the
// blocking overlay is genuinely gone by then, and must clear that stale
// state before proceeding. (2) B-064's original scenario — a single tap
// dispatches to both a button's press handler and the motion listener
// nearly simultaneously (no built-in mutual exclusion between plugin
// entry points, confirmed in SDK_DOC.md), so the motion listener's own
// reaction can start racing a button-driven operation from the very same
// tap, before either view has fully rendered/attached. Either way, a
// deliberate new operation must cancel whatever's pending rather than
// silently clobber it. The generation bump is highlightManager's own
// guard (separate from pickerBridge's state) so a highlight's superseded
// cleanup can't race the newly-started operation (same class as B-039);
// cancelPending() is a strict superset of the old dismissHighlight() call
// — it resolves the highlight too, alongside the other three pending
// states.
export function preemptPending(): void {
  _hlGeneration++;
  cancelPending();
}
