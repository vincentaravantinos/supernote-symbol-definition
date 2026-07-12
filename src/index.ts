import {PluginCommAPI, PluginManager} from 'sn-plugin-lib';
import {
  BTN_DEFINE_ID, BTN_RENAME_ID,
  BUILD_TAG, LOG, ELEMENT_TYPES,
} from './constants';
import {acquireBusy, releaseBusy} from './logic/busy';
import {parseTag} from './utils/tags';
import {defineAction} from './logic/defineAction';
import {useSymbolAction} from './logic/useSymbolAction';
import {renameAction} from './logic/renameAction';
import {ensureHealthy, findOrphanedReferences} from './logic/symbolTable';
import {showBusy, setIdle, openOrphansList} from './logic/pickerBridge';
import {goToDefWithHighlight, sweepActiveHL} from './logic/highlightManager';
import {hitTest, ensurePageLoaded, invalidatePage} from './logic/refRectCache';
import {checkOrphanedRefs} from './logic/orphanWarning';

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

// Return the symbolId of any SD_DEF/SD_DEFM stroke in the lasso, or null.
function findDefSymbolId(elements: any[]): string | null {
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind === 'def' || tag.kind === 'defm') return tag.id;
  }
  return null;
}

// ---- rename two-phase state --------------------------------------------------

interface PendingRename { symbolId: string; filePath: string; }
let _pendingRename: PendingRename | null = null;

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
  if (_highlightInFlight) return;

  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number     = pageRes?.success ? pageRes.result : -1;
  const filePath: string = pathRes?.success ? pathRes.result : '';
  if (!filePath || page < 0) return;

  if (page !== _motionPage || filePath !== _motionFile) return;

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
  goToDefWithHighlight(hit.filePath, hit.defPage, hit.symbolId)
    .catch(e => console.error(`${LOG} goToDefWithHighlight error`, e))
    .finally(() => { _highlightInFlight = false; });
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
        } else if (findDefSymbolId(elements)) {
          resultMessage = 'Selection contains definition strokes — use Rename Symbol instead.';
        } else {
          // Show busy view immediately so the user gets feedback before ensureHealthy/defineAction.
          showBusy();
          try { await PluginManager.showPluginView(); viewShown = true; } catch {}
          await ensureHealthy(filePath);
          resultMessage = await defineAction(filePath, page, elements);
        }

      } else if (buttonId === BTN_RENAME_ID) {
        await ensureHealthy(filePath);
        // If the pending rename is for a different file, cancel it.
        if (_pendingRename && _pendingRename.filePath !== filePath) {
          _pendingRename = null;
        }

        if (_pendingRename === null) {
          // Phase 1: user should lasso the symbol to rename.
          const symbolId = findDefSymbolId(elements);
          if (!symbolId) {
            resultMessage = 'Lasso the symbol you want to rename, then press Rename Symbol.';
          } else {
            _pendingRename = {symbolId, filePath};
            resultMessage =
              'Now draw your new symbol somewhere on the page, lasso it, and press Rename Symbol again.';
          }
        } else {
          // Phase 2: user should lasso the new ink.
          const newEls = elements.filter(
            el => el?.type === ELEMENT_TYPES.STROKE && parseTag(el?.userData).kind === 'unknown',
          );
          if (newEls.length === 0) {
            // Maybe user changed their mind and picked a different symbol.
            const newSymbolId = findDefSymbolId(elements);
            if (newSymbolId) {
              _pendingRename = {symbolId: newSymbolId, filePath};
              resultMessage =
                'Now draw your new symbol somewhere on the page, lasso it, and press Rename Symbol again.';
            } else {
              resultMessage =
                'No new strokes found — draw your new symbol, lasso it, then press Rename Symbol.';
            }
          } else {
            const pending = _pendingRename;
            _pendingRename = null;
            resultMessage =
              await renameAction(filePath, page, pending.symbolId, newEls) ?? 'Symbol redefined.';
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
  if (resultMessage) alert(resultMessage);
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

    await ensureHealthy(filePath);

    showBusy();
    await PluginManager.showPluginView();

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
    await PluginManager.showPluginView();

    console.log(`${LOG} sidebar "Inspect Orphans" fired build=${BUILD_TAG}`);
    const groups = await findOrphanedReferences(filePath);
    if (groups.length === 0) {
      resultMessage = 'No orphaned references found.';
    } else {
      await openOrphansList(groups);
    }
  } catch (e) {
    console.error(`${LOG} handleInspectOrphansButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    releaseBusy();
    setIdle();
    try { await PluginManager.closePluginView(); } catch {}
  }

  if (resultMessage) alert(resultMessage);
}
