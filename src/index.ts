import {PluginCommAPI, PluginNoteAPI, PluginManager} from 'sn-plugin-lib';
import {
  BTN_DEFINE_ID, BTN_GOTO_ID, BTN_RENAME_ID,
  BUILD_TAG, LOG, ELEMENT_TYPES,
} from './constants';
import {acquireBusy, releaseBusy} from './logic/busy';
import {parseTag} from './utils/tags';
import {defineAction} from './logic/defineAction';
import {useSymbolAction} from './logic/useSymbolAction';
import {showBusy, setIdle} from './logic/pickerBridge';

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

// ---- motion listener hook (Phase 4 will populate this) ---------------------

export async function onMotionDown(_toolType: number): Promise<void> {
  // Phase 4: hit-test refRectCache and fire goToDefWithHighlight.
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

    showBusy();
    try { await PluginManager.showPluginView(); viewShown = true; } catch {}

    console.log(`${LOG} button=${buttonId} page=${page} elements=${elements.length} build=${BUILD_TAG}`);

    const kind = classifySelection(elements);
    try {
      if (buttonId === BTN_DEFINE_ID) {
        if (kind === 'goto' || kind === 'rename') {
          resultMessage = 'Selection contains tagged strokes — use Go to Definition or Rename instead.';
        } else {
          resultMessage = await defineAction(filePath, page, elements);
        }
      } else if (buttonId === BTN_GOTO_ID) {
        resultMessage = 'Go to Definition — not yet implemented.';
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
