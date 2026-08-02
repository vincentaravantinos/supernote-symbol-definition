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

// ---- highlight screen-rect computation (CR-018) ------------------------------

async function computeHighlightScreenRect(
  filePath: string,
  defPage: number,
  symbolId: string,
): Promise<{left: number; top: number; width: number; height: number} | null> {
  // Get page size for coordinate conversion.
  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, defPage);
  const pageSize: PageSize =
    sizeRes?.success && sizeRes.result
      ? {width: sizeRes.result.width, height: sizeRes.result.height}
      : {width: 1404, height: 1872};

  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);

  // Read definition strokes to get their bounding box.
  const defTagged = await resolveSymbolElementsOnPage(filePath, defPage, symbolId, ['def', 'defm']);
  if (defTagged.length === 0) {
    console.warn(`${LOG} computeHighlightScreenRect: no def strokes for ${symbolId} on page ${defPage}`);
    return null;
  }
  const serialized = await Promise.all(defTagged.map(te => serializeStroke(te.el)));
  const defStrokes = serialized.filter((s): s is NonNullable<typeof s> => s !== null);
  const emrBbox = strokesBoundingBoxEMR(defStrokes, pageSize);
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
  const rect = await computeHighlightScreenRect(filePath, defPage, symbolId);
  if (!rect) return false;
  await showHighlight(rect);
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
