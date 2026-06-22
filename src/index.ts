import {PluginCommAPI, PluginNoteAPI, PluginManager} from 'sn-plugin-lib';
import {
  BTN_DEFINE_ID, BTN_RENAME_ID,
  BUILD_TAG, LOG, ELEMENT_TYPES,
} from './constants';
import {acquireBusy, releaseBusy} from './logic/busy';
import {parseTag} from './utils/tags';
import {defineAction} from './logic/defineAction';
import {useSymbolAction} from './logic/useSymbolAction';
import {showBusy, setIdle} from './logic/pickerBridge';
import {goToDefWithHighlight} from './logic/highlightManager';
import {hitTest, ensurePageLoaded, invalidatePage} from './logic/refRectCache';

// ---- selection classifier ---------------------------------------------------

type SelectionKind =
  | 'define'   // all untagged strokes (or mix of untagged + non-strokes)
  | 'goto'     // contains at least one SD_REF stroke
  | 'rename'   // contains SD_DEF anchor + at least one untagged stroke
  | 'mixed'    // ambiguous — show guidance
  | 'empty';

function classifySelection(elements: any[]): SelectionKind {
  if (elements.length === 0) return 'empty';
  let hasDef = false, hasRef = false, hasUntagged = false;
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind === 'def' || tag.kind === 'defm') hasDef = true;
    else if (tag.kind === 'ref') hasRef = true;
    else if (tag.kind === 'unknown') hasUntagged = true;
    // 'table' and 'hl' strokes are plugin-managed carriers — ignore them
  }
  if (hasRef && !hasDef && !hasUntagged) return 'goto';
  if (hasDef && hasUntagged && !hasRef)  return 'rename';
  if (!hasDef && !hasRef)                return 'define'; // all untagged (+ non-strokes ignored)
  return 'mixed';
}

// ---- motion listener --------------------------------------------------------

let _motionPage = -1;
let _motionFile: string | null = null;
let _highlightInFlight = false;

// Called from index.js for every ACTION_DOWN with toolType=1 (finger).
export async function onMotionDown(x: number, y: number): Promise<void> {
  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number     = pageRes?.success  ? pageRes.result  : -1;
  const filePath: string = pathRes?.success  ? pathRes.result  : '';
  if (!filePath || page < 0) return;

  // Warm the cache when entering a new page.
  if (page !== _motionPage || filePath !== _motionFile) {
    if (_motionPage >= 0) invalidatePage(_motionPage);
    _motionPage = page;
    _motionFile = filePath;
    await ensurePageLoaded(filePath, page);
  }

  if (_highlightInFlight) return;

  const hit = hitTest(page, x, y);
  if (!hit) return;

  _highlightInFlight = true;
  console.log(`${LOG} onMotionDown: hit ref=${hit.refId} sym=${hit.symbolId} → defPage=${hit.defPage}`);
  goToDefWithHighlight(hit.filePath, hit.defPage, hit.symbolId)
    .catch(e => console.error(`${LOG} goToDefWithHighlight error`, e))
    .finally(() => { _highlightInFlight = false; });
}

// ---- lasso button handler --------------------------------------------------

export async function handleLassoButton(buttonId: number): Promise<void> {
  if (!acquireBusy()) { alert('Busy — please wait.'); return; }
  const watchdog = setTimeout(() => releaseBusy(), 60_000);
  let viewShown = false;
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

    const elementsRes: any = await PluginCommAPI.getLassoElements();
    const elements: any[]  = elementsRes?.success ? (elementsRes.result ?? []) : [];
    if (elements.length === 0) { resultMessage = 'Please make a selection first.'; return; }

    console.log(`${LOG} button=${buttonId} page=${page} elements=${elements.length} build=${BUILD_TAG}`);

    const kind = classifySelection(elements);
    try {
      if (buttonId === BTN_DEFINE_ID) {
        if (kind === 'goto') {
          resultMessage = 'These are reference strokes — tap them with your finger to jump to the definition.';
        } else if (kind === 'rename') {
          resultMessage = 'Selection contains definition strokes — use Rename Symbol instead.';
        } else {
          showBusy();
          try { await PluginManager.showPluginView(); viewShown = true; } catch {}
          resultMessage = await defineAction(filePath, page, elements);
        }
      } else if (buttonId === BTN_RENAME_ID) {
        resultMessage = 'Rename Symbol — not yet implemented.';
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
