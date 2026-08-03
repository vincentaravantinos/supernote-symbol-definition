import {PixelRatio} from 'react-native';
import {PluginFileAPI, PluginCommAPI, PluginManager, PointUtils} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {PageSize} from '../model/types';
import {serializeStroke, strokesBoundingBoxEMR} from '../utils/elementSerializer';
import {resolveSymbolElementsOnPage, sweepHLOnPage} from './resolve';
import {emrBboxToScreenRect} from './refRectCache';
import {showHighlight, dismissHighlight, setIdle} from './pickerBridge';

// ---- tight poll (no setTimeout) -------------------------------------------

async function pollForPage(targetPage: number, maxPolls = 300): Promise<void> {
  for (let i = 0; i < maxPolls; i++) {
    const res: any = await PluginCommAPI.getCurrentPageNum();
    if (res?.success && res.result === targetPage) return;
  }
  console.warn(`${LOG} pollForPage: gave up after ${maxPolls} polls (target=${targetPage})`);
}

// ---- highlight screen-rect computation (CR-018; CR-025: up to 2 rects) ------

type Rect = {left: number; top: number; width: number; height: number};

// Resolves one tag kind's strokes for a symbol into a screen rect, or null
// if none are found on the page. Shared by both windows CR-025 spotlights:
// the symbol's own ink (['def', 'defm'], always expected) and its assigned
// definition content (['defcontent'], optional).
async function computeRectForKinds(
  filePath: string,
  page: number,
  symbolId: string,
  kinds: Array<'def' | 'defm' | 'defcontent'>,
  pageSize: PageSize,
  pageMaxX: number,
  pageMaxY: number,
): Promise<Rect | null> {
  const tagged = await resolveSymbolElementsOnPage(filePath, page, symbolId, kinds as any);
  if (tagged.length === 0) return null;
  const serialized = await Promise.all(tagged.map(te => serializeStroke(te.el)));
  const strokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  const emrBbox = strokesBoundingBoxEMR(strokes, pageSize);
  if (!emrBbox) return null;

  // Convert EMR bbox to screen coords with generous padding.
  const PAD = 400; // EMR units
  const {left, top, right, bottom} = emrBboxToScreenRect(
    emrBbox, pageSize, pageMaxX, pageMaxY, PAD,
  );
  // emrBboxToScreenRect's output is in the same raw-physical-pixel space as
  // pageSize (matches native rendering/hit-testing elsewhere) — but a React
  // Native View's left/top/width/height are interpreted in density-
  // independent pixels. Confirmed on-device: pageSize 1404x1872 vs RN's
  // own Dimensions.get('window') 993.98x1325.31, ratio ~1.4125, matching
  // PixelRatio.get(). Divide through so the overlay lines up with the note.
  const dp = PixelRatio.get();
  return {
    left: left / dp,
    top: top / dp,
    width: (right - left) / dp,
    height: (bottom - top) / dp,
  };
}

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

// Returns [nameRect] or [nameRect, contentRect] — the symbol's own ink is
// required (null overall if not found there), definition content (CR-025)
// is optional and simply omitted when the symbol has none assigned
// (REQ-108/110). Both windows are widened to enclose the ≝ marker, so
// each spotlighted window visibly ties back to the symbol it belongs to.
async function computeSpotlightRects(
  filePath: string,
  page: number,
  symbolId: string,
): Promise<Rect[] | null> {
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);

  const nameRect = await computeRectForKinds(filePath, page, symbolId, ['def', 'defm'], pageSize, pageMaxX, pageMaxY);
  if (!nameRect) {
    console.warn(`${LOG} computeSpotlightRects: no def strokes for ${symbolId} on page ${page}`);
    return null;
  }
  const markerRect = await computeMarkerRect(filePath, page, symbolId);
  const nameRectFull = markerRect ? unionRect(nameRect, markerRect) : nameRect;

  const contentRect = await computeRectForKinds(filePath, page, symbolId, ['defcontent'], pageSize, pageMaxX, pageMaxY);
  if (!contentRect) return [nameRectFull];
  const contentRectFull = markerRect ? unionRect(contentRect, markerRect) : contentRect;
  return [nameRectFull, contentRectFull];
}

// ---- navigate + show (CR-018: highlight is a plugin-view overlay, never
// written to the note — see DECISIONS.md for the race this generation
// counter guards against) --------------------------------------------------

let _hlGeneration = 0;

// Navigate to defPage and wait for arrival. Callers should release any busy
// token right after this returns — REQ-034 requires other operations to
// proceed normally (no "Busy" message) while a highlight is still showing.
export async function navigateToDefinition(filePath: string, defPage: number): Promise<void> {
  console.log(`${LOG} navigateToDefinition: defPage=${defPage}`);
  await pollForPage(defPage);
  await PluginCommAPI.reloadFile();
  // One-time cleanup of any leftover GEO highlight from before CR-018 —
  // nothing writes one going forward, so this only ever matters once per
  // page, for notes that already had a stale one from an older build.
  await sweepHLOnPage(filePath, defPage);
}

// Shows the highlight overlay and awaits its dismissal (tap anywhere, or
// preemption via dismissHighlightIfShowing()). Only closes the plugin view
// itself if nothing has preempted it since — a preempting operation owns its
// own view lifecycle (same race class as B-032/B-039).
// Returns whether a definition was actually found — REQ-053/REQ-054: a
// caller whose cached "this reference is valid" expectation turns out
// stale (the definition isn't really there anymore) needs to know, so it
// can mark the reference as orphaned and tell the user, instead of
// leaving the tap looking like it did nothing. When nothing is found,
// this function deliberately does *not* touch the view itself (no
// setIdle/closePluginView) — the caller owns that, since it still needs
// the view open to show its own message afterward.
export async function showHighlightAndAwaitDismiss(
  filePath: string,
  defPage: number,
  symbolId: string,
): Promise<boolean> {
  const myGen = ++_hlGeneration;
  const rects = await computeSpotlightRects(filePath, defPage, symbolId);
  if (!rects) return false;
  await showHighlight(rects);
  if (_hlGeneration === myGen) {
    setIdle();
    try { await PluginManager.closePluginView(); } catch {}
  }
  return true;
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
  const rects = await computeSpotlightRects(filePath, page, symbolId);
  if (!rects) return false;
  await showHighlight(rects);
  if (_hlGeneration === myGen) {
    setIdle();
    try { await PluginManager.closePluginView(); } catch {}
  }
  return true;
}

// Called from toolbar button handlers (alongside cleanupOrphanedPicker) so a
// lingering highlight doesn't block or interfere with a newly started
// operation (REQ-034).
export function dismissHighlightIfShowing(): void {
  _hlGeneration++;
  dismissHighlight();
}
