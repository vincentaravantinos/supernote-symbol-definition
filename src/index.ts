import {Alert} from 'react-native';
import {PluginCommAPI, PluginManager} from 'sn-plugin-lib';
import {
  BTN_DEFINE_ID,
  BUILD_TAG, LOG, ELEMENT_TYPES,
} from './constants';
import {acquireBusy, releaseBusy} from './logic/busy';
import {parseTag} from './utils/tags';
import {defineAction} from './logic/defineAction';
import {useSymbolAction} from './logic/useSymbolAction';
import {renameAction} from './logic/renameAction';
import {ensureHealthy} from './logic/symbolTable';
import {showBusy, setIdle} from './logic/pickerBridge';
import {goToDefWithHighlight, sweepActiveHL} from './logic/highlightManager';
import {hitTest, ensurePageLoaded, invalidatePage} from './logic/refRectCache';
import {checkOrphanedRefs} from './logic/orphanWarning';
import {generateOrphanReport} from './logic/orphanReport';

// Wait for a state update (e.g. showBusy()) to actually be
// committed/painted before revealing the native plugin view —
// showPluginView() can otherwise capture stale (pre-update) content if
// called before React's render has flushed. Double rAF is the standard RN
// "wait for the next frame to have been committed" technique (B-029).
function waitForPaint(): Promise<void> {
  return new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

// ---- selection helpers ------------------------------------------------------

// True if the lasso contains any SD_REF strokes (and no def strokes).
function isGoToSelection(elements: any[]): boolean {
  let hasDef = false, hasRef = false;
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const k = parseTag(el?.userData).kind;
    if (k === 'def' || k === 'defm') hasDef = true;
    else if (k === 'ref') hasRef = true;
  }
  return hasRef && !hasDef;
}

// Return the symbolId of any SD_DEF/SD_DEFM stroke, or the ≜ marker (a TEXT
// element tagged SD_DEFMARK), found in the lasso — or null if neither is present.
function findDefSymbolId(elements: any[]): string | null {
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (el?.type === ELEMENT_TYPES.STROKE && (tag.kind === 'def' || tag.kind === 'defm')) return tag.id;
    if (el?.type === ELEMENT_TYPES.TEXT && tag.kind === 'defmark') return tag.id;
  }
  return null;
}

// ---- motion listener --------------------------------------------------------

let _motionPage = -1;
let _motionFile: string | null = null;
let _highlightInFlight = false;
let _needsOrphanCheck = false;

// Records the page/file at finger-down time. No getElements calls here —
// the native element list may be mid-modification while action=0 fires.
export async function onMotionDown(): Promise<void> {
  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number     = pageRes?.success ? pageRes.result : -1;
  const filePath: string = pathRes?.success ? pathRes.result : '';
  if (!filePath || page < 0) return;

  if (page !== _motionPage || filePath !== _motionFile) {
    if (_motionPage >= 0) invalidatePage(_motionPage);
    _motionPage = page;
    _motionFile = filePath;
    _needsOrphanCheck = true;
  }
}

// Called from index.js for every ACTION_UP with toolType=1 (finger).
// By action=1 the gesture is complete and the native element list is stable.
// If the page changed since action=0 it was a navigation gesture — skip entirely.
export async function onMotionUp(x: number, y: number): Promise<void> {
  if (_highlightInFlight) {
    console.log(`${LOG} onMotionUp: [B-019/A] bailed — highlight already in flight`);
    return;
  }

  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number     = pageRes?.success ? pageRes.result : -1;
  const filePath: string = pathRes?.success ? pathRes.result : '';
  if (!filePath || page < 0) return;

  if (page !== _motionPage || filePath !== _motionFile) {
    console.log(`${LOG} onMotionUp: [B-019/B] bailed — page/file changed since finger-down (page=${page} motionPage=${_motionPage} sameFile=${filePath === _motionFile})`);
    return;
  }

  await ensurePageLoaded(filePath, page);
  await sweepActiveHL(filePath, page);

  const hit = hitTest(page, x, y);
  if (!hit) {
    if (_needsOrphanCheck) {
      _needsOrphanCheck = false;
      checkOrphanedRefs(filePath, page).catch(e => console.error(`${LOG} checkOrphanedRefs error`, e));
    }
    return;
  }

  _highlightInFlight = true;
  console.log(`${LOG} onMotionUp: hit ref=${hit.refId} sym=${hit.symbolId} → defPage=${hit.defPage}`);
  (async () => {
    if (!acquireBusy()) return; // another operation in progress — skip this tap
    showBusy();
    await waitForPaint();
    try { await PluginManager.showPluginView(); } catch {}
    try {
      await goToDefWithHighlight(hit.filePath, hit.defPage, hit.symbolId);
    } catch (e) {
      console.error(`${LOG} goToDefWithHighlight error`, e);
    } finally {
      releaseBusy();
      setIdle();
      try { await PluginManager.closePluginView(); } catch {}
    }
  })().finally(() => { _highlightInFlight = false; });
}

// ---- lasso button handler --------------------------------------------------

export async function handleLassoButton(buttonId: number): Promise<void> {
  if (!acquireBusy()) return; // already processing — running op's busy view is visible
  const watchdog = setTimeout(() => releaseBusy(), 60_000);
  let viewShown = false;
  let resultMessage: string | null = null;

  try {
    const [filePathRes, pageRes]: any[] = await Promise.all([
      PluginCommAPI.getCurrentFilePath(),
      PluginCommAPI.getCurrentPageNum(),
    ]);
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    if (!pageRes?.success || typeof pageRes.result !== 'number') {
      resultMessage = 'Cannot get current page.'; return;
    }
    const filePath = filePathRes.result as string;
    const page     = pageRes.result as number;

    const elementsRes: any = await PluginCommAPI.getLassoElements();
    const elements: any[]  = elementsRes?.success ? (elementsRes.result ?? []) : [];
    if (elements.length === 0) { resultMessage = 'Please make a selection first.'; return; }

    console.log(`${LOG} button=${buttonId} page=${page} elements=${elements.length} build=${BUILD_TAG}`);

    try {
      if (buttonId === BTN_DEFINE_ID) {
        if (isGoToSelection(elements)) {
          resultMessage = 'These are reference strokes — tap them with your finger to jump to the definition.';
        } else {
          const symbolId = findDefSymbolId(elements);
          let proceed = true;
          let contentStrokes: any[] = [];

          if (symbolId) {
            // Redefine: every stroke in the selection is the new content, tagged
            // or not — a subset of old tagged strokes means "keep only this
            // part"; untagged strokes are fresh ink; both can be mixed.
            contentStrokes = elements.filter(el => el?.type === ELEMENT_TYPES.STROKE);
            if (contentStrokes.length === 0) {
              resultMessage =
                'You pressed Define/Rename Symbol on an already-defined symbol. This lets you rename it, ' +
                'but you haven\'t selected any new name — lasso the new (or kept) ink together with ' +
                'the ≜ marker and try again.';
              proceed = false;
            }
            // No confirmation dialog — the underline + ≝ marker (and the
            // "Define/Rename Symbol" button name itself) already make it
            // clear this redefines existing content. An earlier version
            // asked for confirmation here; dropped as redundant, and it
            // also sidesteps a pen/EMR-vs-touch quirk where tapping a
            // native dialog's buttons with the pen left a stray mark on
            // the page underneath (B-026, DECISIONS.md 2026-07-22).
          }

          if (proceed) {
            // Show busy view immediately so the user gets feedback before ensureHealthy/the action.
            showBusy();
            await waitForPaint();
            try { await PluginManager.showPluginView(); viewShown = true; } catch {}
            await ensureHealthy(filePath);

            if (symbolId) {
              resultMessage = await renameAction(filePath, page, symbolId, contentStrokes);
            } else {
              resultMessage = await defineAction(filePath, page, elements);
            }
          }
        }
      }
    } finally {
      for (const el of elements) { try { el.recycle?.(); } catch {} }
    }
  } catch (e) {
    console.error(`${LOG} handleLassoButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    releaseBusy();
    setIdle();
    if (viewShown) { try { await PluginManager.closePluginView(); } catch {} }
  }

  // Alert after view is closed so it isn't suppressed.
  if (resultMessage) Alert.alert('Info', resultMessage);
}

// ---- sidebar button handler ------------------------------------------------

export async function handleSidebarButton(): Promise<void> {
  if (!acquireBusy()) { alert('Busy — please wait.'); return; }
  // Extended watchdog: user may spend time browsing the picker.
  const watchdog = setTimeout(() => releaseBusy(), 300_000);
  let resultMessage: string | null = null;

  try {
    const filePathRes: any = await PluginCommAPI.getCurrentFilePath();
    const pageRes: any     = await PluginCommAPI.getCurrentPageNum();
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    if (!pageRes?.success || typeof pageRes.result !== 'number') {
      resultMessage = 'Cannot get current page.'; return;
    }
    const filePath = filePathRes.result as string;
    const page     = pageRes.result as number;

    // Busy view up front — ensureHealthy (B-016: healTable runs every
    // call now) does one getElements call per symbol/ref and can take
    // several seconds on a content-heavy note. Showing it only after
    // ensureHealthy (the old order) meant that entire wait had zero
    // visual feedback (Bug D/B-029).
    showBusy();
    await waitForPaint();
    await PluginManager.showPluginView();

    await ensureHealthy(filePath);

    console.log(`${LOG} sidebar "Use Symbol" fired page=${page} build=${BUILD_TAG}`);
    resultMessage = await useSymbolAction(filePath, page);
  } catch (e) {
    console.error(`${LOG} handleSidebarButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    releaseBusy();
    setIdle();
    try { await PluginManager.closePluginView(); } catch {}
  }

  if (resultMessage) alert(resultMessage);
}

// ---- inspect-orphans sidebar button handler ---------------------------------

export async function handleInspectOrphansButton(): Promise<void> {
  if (!acquireBusy()) { alert('Busy — please wait.'); return; }
  const watchdog = setTimeout(() => releaseBusy(), 300_000);
  let resultMessage: string | null = null;

  try {
    const filePathRes: any = await PluginCommAPI.getCurrentFilePath();
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    const filePath = filePathRes.result as string;

    showBusy();
    await waitForPaint();
    await PluginManager.showPluginView();

    console.log(`${LOG} sidebar "Inspect Orphans" fired build=${BUILD_TAG}`);
    resultMessage = await generateOrphanReport(filePath);
  } catch (e) {
    console.error(`${LOG} handleInspectOrphansButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    releaseBusy();
    setIdle();
    try { await PluginManager.closePluginView(); } catch {}
  }

  if (resultMessage) Alert.alert('Info', resultMessage);
}
