import {PluginCommAPI, PluginManager, PluginFileAPI, PointUtils} from 'sn-plugin-lib';
import {
  BUILD_TAG, LOG, ELEMENT_TYPES, PERM_FILE_READ, TAP_BUTTON_WINDOW_MS,
} from './constants';
import {acquireBusy, isBusy, isCurrent, releaseBusy} from './logic/busy';
import {parseTag} from './utils/tags';
import {defineAction} from './logic/defineAction';
import {insertReferenceAction} from './logic/useSymbolAction';
import {renameAction, rebuildReferences} from './logic/renameAction';
import {assignDefinitionAction} from './logic/assignDefinitionAction';
import {ensureHealthy, resolveMovedDefinition, liveSymbolIds} from './logic/symbolTable';
import {getElements} from './logic/resolve';
import {openResults, openChoice, openPicker, showBusy, setIdle, showMessage, showConfirm, showNotice, getPickerState, cancelPending, isAwaitingInput, updateBusyText} from './logic/pickerBridge';
import {navigateToDefinition, showHighlightAndAwaitDismiss, showSymbolSpotlightAndAwaitDismiss, preemptPending, jumpAndSpotlight} from './logic/highlightManager';
import {repairPreviews} from './logic/previewRepair';
import {hitTest, hitTestOrphan, hitTestDef, ensurePageLoaded, invalidatePage, invalidateAllLoadedPages} from './logic/refRectCache';
import {markOrphanInstance} from './logic/orphanWarning';
import {ResultList, cachedOrphans, cachedUsages, gatherOrphans, gatherUsages} from './logic/resultLists';
import {recoverOrphanAction} from './logic/recoverOrphanAction';
import {ensureNotePermission, hasPermissions} from './logic/permissions';
import {duplicateCopiesRefusal} from './logic/refusals';
import {classify, findDefSymbolIds, findRefSymbolIds, TermOp} from './logic/termOperations';
import {linkReferences, unlinkedReferences} from './logic/refLinks';
import {isInsidePage} from './utils/placement';
import {serializeStroke, strokesBoundingBoxEMR, getPageSizeOrDefault} from './utils/elementSerializer';

// Shows a result/info message in the plugin's own view rather than a native
// dialog — a pen tap on a native dialog's OK button leaks through as a stray
// ink stroke on the page underneath (B-026/B-036).
// State update before showPluginView(), same as showBusy() elsewhere
// (SDK_DOC.md §7: showPluginView() doesn't guarantee a repaint) — otherwise the reveal can paint the stale pre-message content
// and nothing then forces a second paint.
//
// B-057/B-045: `viewAlreadyOpen` lets a caller that already has the view
// open (e.g. it just showed a busy indicator on the same view a moment
// ago) skip this function's own showPluginView() call entirely. Closing
// the prior view and immediately reopening it — instead of just
// transitioning the same live view's state — let the native attach/detach
// sequences race: the JS side of both calls can resolve well before the
// native side has actually finished the corresponding work, and when the
// reopen overlaps the still-in-progress close, the new content can end up
// attached-but-never-rendered, with nothing left for the user to tap to
// dismiss it and the native "disable drawing under this view" registration
// stuck on indefinitely.
async function showResultMessage(text: string, viewAlreadyOpen = false): Promise<void> {
  const dismissed = showMessage(text);
  if (!viewAlreadyOpen) {
    try { await PluginManager.showPluginView(); } catch {}
  }
  try {
    await dismissed;
  } finally {
    try { await PluginManager.closePluginView(); } catch {}
  }
}

// CR-021: a purely informational notice that dismisses itself — unlike
// showResultMessage, does not block the caller (fires and returns
// immediately) and requires no OK tap. Checks the mode is still
// 'notice' before cleaning up, so a newer operation that has since
// taken over the view isn't clobbered (same discipline as
// highlightManager.ts's generation guard).
function showBusyNotice(text: string, ms = 1500): void {
  showNotice(text);
  PluginManager.showPluginView().catch(() => {});
  setTimeout(() => {
    if (getPickerState().mode === 'notice') {
      setIdle();
      PluginManager.closePluginView().catch(() => {});
    }
  }, ms);
}

// B-039: only clean up when the previous invocation is specifically
// caught waiting on the picker/message — the one case a torn-down view
// (e.g. screen sleep) makes provably unrecoverable. Anything else may
// still be genuinely running (native calls aren't gated by view
// visibility) — leave that to the normal acquireBusy() guard right after
// this call in each of the three toolbar handlers.
function cleanupOrphanedPicker(): void {
  if (isBusy() && isAwaitingInput()) {
    console.warn(`${LOG} orphaned picker/message detected (view torn down while awaiting input) — cleaning up`);
    cancelPending();
    releaseBusy();
  }
}

// ---- motion listener --------------------------------------------------------

let _motionPage = -1;
let _motionFile: string | null = null;
let _pageCount = -1;            // B-088
let _countFile: string | null = null;
let _highlightInFlight = false;
// B-091: whether the page took this touch, asked at finger-down. The
// listener also gets taps the tablet's own panels/menus handle; while one
// is open canHandwrite() is false. Asked here, not at the lift: by then
// the panel may have closed. A failed call counts as "page" (as before).
let _downOnPage: Promise<boolean> = Promise.resolve(true);

// B-091: when one of our buttons was last pressed. canHandwrite() doesn't
// follow the plugin list, so a tap there is caught by its button press
// arriving right after the lift (see onMotionUp).
let _lastButtonPressAt = 0;
export function noteButtonPress(): void {
  _lastButtonPressAt = Date.now();
}

// Waits up to TAP_BUTTON_WINDOW_MS after the lift for a button press.
// Only once the tap has hit something (B-092): the tablet follows a
// tapped link ~240 ms after the lift, so the page must be read first.
// No timer between checks: JS timers don't fire while the tablet is idle
// (SDK_DOC.md) — same loop as pollForPage; each check is ~8 ms of IPC.
async function buttonPressedAfter(liftAt: number): Promise<boolean> {
  while (_lastButtonPressAt < liftAt && Date.now() - liftAt < TAP_BUTTON_WINDOW_MS) {
    await PluginCommAPI.getCurrentPageNum();
  }
  return _lastButtonPressAt >= liftAt;
}

// Records the page/file at finger-down time. No getElements calls here —
// the native element list may be mid-modification while action=0 fires.
export async function onMotionDown(): Promise<void> {
  _downOnPage = PluginCommAPI.canHandwrite().then(
    (r: any) => !(r?.success && r.result === false),
    () => true,
  );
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
  }
}

// Called from index.js for every ACTION_UP with toolType=1 (finger).
// By action=1 the gesture is complete and the native element list is stable.
// If the page changed since action=0 it was a navigation gesture — skip entirely.
export async function onMotionUp(x: number, y: number): Promise<void> {
  const liftAt = Date.now();
  if (_highlightInFlight) {
    console.log(`${LOG} [B-070] onMotionUp: _highlightInFlight guard bailed`);
    return;
  }
  if (!(await _downOnPage)) {
    console.log(`${LOG} onMotionUp: tap on the tablet's own panel/menu — ignored (B-091)`);
    return;
  }
  // Kept well ahead of the B-027 page recheck below, which must stay
  // immediately before ensurePageLoaded's getElements.
  if (!(await hasPermissions([PERM_FILE_READ]))) return;

  const [pageRes, pathRes]: any[] = await Promise.all([
    PluginCommAPI.getCurrentPageNum(),
    PluginCommAPI.getCurrentFilePath(),
  ]);
  const page: number     = pageRes?.success ? pageRes.result : -1;
  const filePath: string = pathRes?.success ? pathRes.result : '';
  if (!filePath || page < 0) {
    console.log(`${LOG} [B-070] onMotionUp: getCurrentPageNum/getCurrentFilePath guard bailed page=${page} filePath=${filePath}`);
    return;
  }

  if (page !== _motionPage || filePath !== _motionFile) {
    console.log(`${LOG} [B-044] onMotionUp: page/file guard bailed page=${page} _motionPage=${_motionPage} fileMatch=${filePath === _motionFile}`);
    return;
  }

  // B-088: a page inserted or deleted renumbers the pages after it — the
  // same page number can now hold different content, with no page change
  // seen. A changed page count clears every page's cached tap areas.
  // (Here, after the permission check — not in onMotionDown.)
  const countRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const count: number = countRes?.success ? countRes.result : -1;
  if (count >= 0 && filePath === _countFile && count !== _pageCount) {
    console.log(`${LOG} onMotionUp: page count ${_pageCount}→${count} — tap areas cleared (B-088)`);
    invalidateAllLoadedPages();
  }
  _pageCount = count;
  _countFile = filePath;

  // B-027: a plain tap (not a swipe) on a page-turn-sensitive native UI
  // zone can still trigger a native page transition (onTurnPageClick ->
  // turnPage -> saveNoteData) — the guard above only catches a page
  // change that had already happened by its own read, not one that starts
  // moments later. Re-checking immediately before the getElements-
  // triggering call below narrows (does not eliminate) that race: calling
  // getElements while native is mid-transition crashes it (B-007/B-008's
  // mechanism, confirmed recurring via this tap-triggered path too).
  const recheckRes: any = await PluginCommAPI.getCurrentPageNum();
  if (!recheckRes?.success || recheckRes.result !== page) {
    console.log(`${LOG} [B-027] onMotionUp: page changed between checks (was ${page}, now ${recheckRes?.result}) — bailing before ensurePageLoaded`);
    return;
  }

  // B-064: a picker/message/confirm/highlight is genuinely open, awaiting
  // a tap of its own, even though isBusy() reads false (deliberately
  // released while awaiting input). Letting a tap that also lands on a
  // definition/reference proceed here would clobber that pending state's
  // view — abandoning its promise mid-interaction, which desyncs React
  // Native's own touch-gesture responder (confirmed via logcat: "Got DOWN
  // touch before receiving UP or CANCEL from last gesture"). Defer to
  // whatever's already pending instead.
  if (isAwaitingInput()) {
    console.log(`${LOG} [B-070] onMotionUp: isAwaitingInput guard bailed`);
    return;
  }

  await ensurePageLoaded(filePath, page);

  const hit = hitTest(page, x, y);
  console.log(`${LOG} [B-071] onMotionUp: hitTest ${hit ? `matched ref=${hit.refId} sym=${hit.symbolId}` : 'missed'}`);
  // CR-019: mark only the specific orphaned reference that was tapped,
  // not a whole-page scan. Every touch runs through this listener
  // regardless of what it hits (B-027) — including taps on the
  // plugin's own picker/message rows, whose fixed screen position can
  // coincidentally overlap a cached orphan rect from the underlying
  // page. Skip while something else is busy so this never races a
  // foreground operation's own native writes.
  const orphanHit = !hit && !isBusy() && hitTestOrphan(page, x, y);
  if (!hit) console.log(`${LOG} [B-071] onMotionUp: hitTestOrphan ${orphanHit ? `matched ref=${orphanHit.refId} sym=${orphanHit.symbolId}` : 'missed'} isBusy=${isBusy()}`);
  // CR-025 (REQ-109/110): tapping a symbol's own ink directly, not a
  // reference to it — same spotlight as "Go to definition", no
  // navigation needed (already on the page).
  const defHit = !hit && !orphanHit && !isBusy() && hitTestDef(page, x, y);
  if (!hit && !orphanHit && !defHit) return;

  // B-091/B-092: a hit may still be a Terms / Term Operations press on
  // the sidebar's plugin list over the page — wait for it, after the
  // reads above.
  if (await buttonPressedAfter(liftAt)) {
    console.log(`${LOG} onMotionUp: tap was a button press — ignored (B-091)`);
    return;
  }

  if (!hit) {
    if (orphanHit) {
      // REQ-055: this symbol is already known gone (removed from the
      // table by an earlier scan) — hitTest above can never match it
      // again, so without this branch showing its own message, a
      // reference could permanently lose the "term no longer exists"
      // message on every tap after the first time the table forgot it,
      // even though the marker keeps getting (harmlessly) re-checked.
      // insertWarnText (via markOrphanInstance) already no-ops on an
      // existing marker (REQ-052, by tag — B-093), so calling it every tap is safe.
      _highlightInFlight = true;
      (async () => {
        const busyToken = acquireBusy();
        if (busyToken === false) return; // another operation in progress — skip this tap
        showBusy();
        try { await PluginManager.showPluginView(); } catch {}
        try {
          await markOrphanInstance(filePath, page, orphanHit.symbolId, orphanHit.refId, orphanHit.reflinkNumInPage);
        } catch (e) {
          console.error(`${LOG} markOrphanInstance error`, e);
        } finally {
          releaseBusy(busyToken);
        }
        await showResultMessage('This term no longer exists.', true);
      })().finally(() => { _highlightInFlight = false; });
      return;
    }

    if (defHit) {
      _highlightInFlight = true;
      (async () => {
        const busyToken = acquireBusy();
        if (busyToken === false) return; // another operation in progress — skip this tap
        showBusy();
        try { await PluginManager.showPluginView(); } catch {}
        releaseBusy(busyToken);
        try {
          const found = await showSymbolSpotlightAndAwaitDismiss(filePath, page, defHit.symbolId);
          if (found) return; // it owns setIdle()/closePluginView() via the generation guard
        } catch (e) {
          console.error(`${LOG} showSymbolSpotlightAndAwaitDismiss error`, e);
        }
        setIdle();
        try { await PluginManager.closePluginView(); } catch {}
      })().finally(() => { _highlightInFlight = false; });
    }
    return;
  }

  _highlightInFlight = true;
  console.log(`${LOG} onMotionUp: hit ref=${hit.refId} sym=${hit.symbolId} → defPage=${hit.defPage}`);
  (async () => {
    const busyToken = acquireBusy();
    if (busyToken === false) return; // another operation in progress — skip this tap
    showBusy();
    // No wait between showBusy() and showPluginView() here (B-019/B-032):
    // a double-requestAnimationFrame wait was tried and removed — it can
    // hang indefinitely while the device is idle (rAF callbacks don't fire
    // until the JS runtime is next pumped by a native event), which let a
    // stalled highlight resume much later and corrupt whatever operation
    // ran concurrently in the meantime. Confirmed no regression without it.
    try {
      await PluginManager.showPluginView();
    } catch (e) {
      console.log(`${LOG} onMotionUp: showPluginView threw`, e);
    }
    // B-052: `landed` replaces the old unconditional-true `navOk` — it
    // reflects whether navigateToDefinition's poll actually confirmed
    // arrival, instead of assuming success whenever nothing threw.
    let landed = false;
    try {
      landed = await navigateToDefinition(hit.filePath, hit.defPage);
    } catch (e) {
      console.error(`${LOG} navigateToDefinition error`, e);
    } finally {
      // Release now, before the highlight-wait below (CR-018) — not so a
      // button can interrupt the highlight while it's actively showing
      // (REQ-034: it can't, confirmed on-device), but so that if the view
      // is later torn down without our JS knowing (screen sleep, B-039)
      // and a button is pressed afterward, it doesn't see a stale "Busy".
      releaseBusy(busyToken);
    }
    try {
      const outcome = await showHighlightAndAwaitDismiss(hit.filePath, hit.defPage, hit.symbolId, landed);
      console.log(`${LOG} [B-070] onMotionUp: showHighlightAndAwaitDismiss outcome=${outcome} landed=${landed}`);
      if (outcome === 'shown') return; // it owns setIdle()/closePluginView() via the generation guard
      if (outcome === 'missing') {
        if (!isBusy()) {
          // REQ-130: before concluding the definition is gone, check
          // whether it exists elsewhere in the note (e.g. cut/pasted to
          // a different page by hand) — only reachable from this already-
          // rare "not found where expected" branch, never the common tap
          // path. Re-acquire the busy token for this window: unlike the
          // markOrphanInstance-only fallback this replaces, this can now
          // run a full-note scan and rewrite a stroke-link, the same
          // class of mutation every other note-writing operation in this
          // codebase already guards with a token.
          const repairToken = acquireBusy();
          if (repairToken !== false) {
            showBusy();
            let resolution: Awaited<ReturnType<typeof resolveMovedDefinition>> = {status: 'inconclusive'};
            try {
              // Not all granted → stays 'inconclusive' (REQ-134, closes quietly).
              if (await hasPermissions()) {
                const pageRes: any = await PluginFileAPI.getElements(page, filePath);
                const pageEls: any[] = pageRes?.success ? (pageRes.result ?? []) : [];
                resolution = await resolveMovedDefinition(filePath, hit.symbolId, hit.refId, page, pageEls);
              }
            } catch (e) {
              console.error(`${LOG} resolveMovedDefinition error`, e);
            }
            releaseBusy(repairToken);

            if (resolution.status === 'moved') {
              // B-062: the reference's own cached defPage (refRectCache) is
              // now stale — without this, the next tap keeps reading the
              // old value and re-triggers this same "repair" forever, even
              // though the link/table are already correctly fixed.
              invalidatePage(page);
              // REQ-131/132/133: repaired, not orphaned — tell the user
              // to tap again instead of claiming the definition is gone.
              const message = landed
                ? "This term has moved and the reference has been repaired — you were taken to where it used to be. Tap it again to go to the right page."
                : "This term has moved — the reference has been repaired. Tap it again to go to the right page.";
              // B-057: view has been open since this function's own
              // showPluginView() call earlier, never closed since — skip
              // showResultMessage's own reopen.
              await showResultMessage(message, true);
              return;
            }
            if (resolution.status === 'gone') {
              // REQ-053/REQ-054/REQ-120: confirmed nowhere in the note —
              // mark it orphaned and tell the user why, instead of
              // leaving the tap looking like it did nothing. The message
              // only claims where navigation landed if it actually did
              // (REQ-120) — otherwise that claim would be false.
              markOrphanInstance(filePath, page, hit.symbolId, hit.refId)
                .catch(e => console.error(`${LOG} markOrphanInstance (fallback) error`, e));
              const message = landed
                ? "This term no longer exists — you've been taken to the page it used to be on."
                : "This term no longer exists.";
              await showResultMessage(message, true);
              return;
            }
            // REQ-134: inconclusive either way — nothing observable, but
            // this arm (unlike 'moved'/'gone' above) never calls
            // showResultMessage, so it must close out the view itself —
            // mirroring the trailing cleanup every other outcome in this
            // function falls through to.
            setIdle();
            try { await PluginManager.closePluginView(); } catch {}
          }
        }
        return;
      }
      if (outcome === 'not-landed') {
        // REQ-035: the term is confirmed to exist exactly where
        // expected (computeSpotlightRects found it) — only landing
        // itself couldn't be confirmed. Distinct from 'inconclusive'
        // (REQ-121, existence itself unknown), which stays silent.
        // B-070: a plain retry was tried and confirmed on-device NOT
        // reliable enough to suggest — point at the two heavier (but
        // actually effective) recovery options instead.
        await showResultMessage("Couldn't confirm arrival — try Repair Terms, or deactivate and reactivate the plugin.", true);
        return;
      }
      // 'inconclusive' (REQ-121): we can't confirm anything right now —
      // bail silently (fall through to the cleanup below), no orphan
      // mark, no message.
    } catch (e) {
      console.error(`${LOG} showHighlightAndAwaitDismiss error`, e);
    }
    setIdle();
    try { await PluginManager.closePluginView(); } catch {}
  })().finally(() => { _highlightInFlight = false; });
}

// REQ-163: references whose ink lies partly or entirely outside the page.
async function offPageReferences(filePath: string, page: number, els: any[], defPageOf: (id: string) => number | undefined): Promise<Array<{symbolId: string; refId: string}>> {
  const pageSize = await getPageSizeOrDefault(filePath, page);
  const bounds = {maxX: PointUtils.getRealMaxX(pageSize), maxY: PointUtils.getRealMaxY(pageSize)};
  const groups = new Map<string, any[]>();
  for (const el of els) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const t: any = parseTag(el?.userData);
    if (t.kind !== 'ref' || defPageOf(t.id) === undefined) continue;
    groups.set(`${t.id}:${t.refId}`, [...(groups.get(`${t.id}:${t.refId}`) ?? []), el]);
  }
  const out: Array<{symbolId: string; refId: string}> = [];
  for (const [k, strokeEls] of groups) {
    const ser = (await Promise.all(strokeEls.map(el => serializeStroke(el)))).filter((x): x is NonNullable<typeof x> => x !== null);
    const bb = strokesBoundingBoxEMR(ser, pageSize);
    if (bb && !isInsidePage(bb, bounds)) { const [symbolId, refId] = k.split(':'); out.push({symbolId, refId}); }
  }
  return out;
}

// REQ-162 (CR-058): every page, every reference not properly linked to its
// term's page → the shared link writer.
async function relinkLostReferences(filePath: string, table: {symbols: Array<{id: string; defPage: number}>}): Promise<void> {
  const totalRes: any = await PluginFileAPI.getNoteTotalPageNum(filePath);
  const total: number = totalRes?.success ? totalRes.result : 0;
  const pageRes: any = await PluginCommAPI.getCurrentPageNum();
  const currentPage: number = pageRes?.success ? pageRes.result : -1;
  const defPageOf = (id: string) => table.symbols.find(s => s.id === id)?.defPage;
  for (let page = 0; page < total; page++) {
    updateBusyText(`Checking links (page ${page + 1} of ${total})…`);
    const res: any = await getElements(filePath, page);
    if (!res?.success) continue;
    // REQ-163: references lying (partly) off the page are rebuilt in place —
    // which keeps them on the page (REQ-049) and links them.
    const offPage = await offPageReferences(filePath, page, res.result ?? [], defPageOf);
    for (const symbolId of new Set(offPage.map(t => t.symbolId))) {
      console.warn(`${LOG} Repair terms: bringing ${offPage.length} off-page reference(s) back on page=${page}`);
      await rebuildReferences(filePath, page, currentPage, defPageOf(symbolId)!, symbolId, offPage.filter(t => t.symbolId === symbolId).map(t => t.refId));
    }
    const fresh: any = offPage.length > 0 ? await getElements(filePath, page) : res;
    const lost = unlinkedReferences(fresh?.success ? (fresh.result ?? []) : [], defPageOf);
    if (lost.length === 0) continue;
    console.warn(`${LOG} Repair terms: relinking ${lost.length} reference(s) on page=${page}`);
    await linkReferences(filePath, page, lost);
  }
}

// ---- Term Operations lasso button (CR-054) ------------------------------------

// Whether the plugin view is open — shared by the operations below so a
// result message can reuse it (B-057).
interface ViewState { shown: boolean }
async function ensureView(v: ViewState): Promise<void> {
  if (v.shown) return;
  try { await PluginManager.showPluginView(); v.shown = true; } catch {}
}

// REQ-400–450: one button; the selection decides which operations apply.
// One → run it; several → let the user choose (REQ-360–390).
export async function handleTermOperationsButton(): Promise<void> {
  noteButtonPress();
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) return; // already processing — running op's busy view is visible
  const watchdog = setTimeout(() => releaseBusy(busyToken), 60_000);
  const view: ViewState = {shown: false};
  let resultMessage: string | null = null;

  try {
    if (!(await ensureNotePermission())) return;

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

    const typeCounts: Record<string, number> = {};
    for (const el of elements) typeCounts[el?.type] = (typeCounts[el?.type] ?? 0) + 1;
    console.log(`${LOG} Term Operations page=${page} elements=${elements.length} types=${JSON.stringify(typeCounts)} build=${BUILD_TAG}`);

    try {
      // REQ-142: whether tagged ink belongs to a term that still exists. A
      // quick check is enough to choose; redefine/assign rescan the whole
      // note before writing (B-046), as before.
      let liveIds = new Set<string>();
      let pageEls: any[] = [];
      if (findDefSymbolIds(elements).length > 0) {
        showBusy();
        await ensureView(view);
        liveIds = liveSymbolIds((await ensureHealthy(filePath)).table);
        const res: any = await getElements(filePath, page);
        pageEls = res?.success ? (res.result ?? []) : [];
      }

      const c = classify(elements, pageEls, liveIds);
      if (c.kind === 'references') resultMessage = await runRecover(filePath, page, elements, view);
      else if (c.kind === 'refusal') resultMessage = c.message;
      else if (c.kind === 'define') resultMessage = await runDefine(filePath, page, elements, liveIds, view);
      else {
        let op: TermOp | null = c.ops[0].op;
        if (c.ops.length > 1) {
          await ensureView(view);
          op = await openChoice(c.ops);
        }
        if (op === 'redefine') resultMessage = await runRedefine(filePath, page, elements, c.symbolId, view);
        else if (op === 'assign' || op === 'detach') resultMessage = await runAssign(filePath, page, elements, c.symbolId, op === 'detach', view);
        else if (op === 'usages') resultMessage = await runUsages(filePath, c.symbolId, view);
      }
    } finally {
      for (const el of elements) { try { el.recycle?.(); } catch {} }
    }
  } catch (e) {
    console.error(`${LOG} handleTermOperationsButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039 revision 4: only clean up shared state if a newer invocation
    // hasn't already taken over (e.g. this one was orphaned by a torn-down
    // view and only resumed because cancelPending() unblocked it) — an
    // unconditional cleanup here would clobber whatever that newer
    // invocation has since set up.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: don't close now if a result message is about to reuse this
      // same view — showResultMessage(text, viewShown) below transitions
      // it directly instead, avoiding the close-then-reopen race.
      if (view.shown && !resultMessage) {
        try { await PluginManager.closePluginView(); } catch {}
      }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, view.shown);
}

// REQ-094–097 (CR-004): recover an orphaned term from its reference, or
// explain a live reference (REQ-095).
async function runRecover(filePath: string, page: number, elements: any[], view: ViewState): Promise<string | null> {
  const refSymbolIds = findRefSymbolIds(elements);
  if (refSymbolIds.length > 1) return 'Lasso references to only one term at a time to recover an orphaned term.';
  const [refSymbolId] = refSymbolIds;
  const {table: refTable} = await ensureHealthy(filePath);
  if (refTable.symbols.find(s => s.id === refSymbolId)) {
    // REQ-095: still a live symbol — nothing to recover here.
    return 'This is a reference, not a term — tap it with your finger to jump to the term instead.';
  }
  // REQ-096: orphaned — confirm before creating anything. The view stays
  // open for the busy overlay below too if confirmed.
  await ensureView(view);
  const confirmed = await showConfirm('The selected term is an orphan. You can re-create the term - this will insert it in the middle of the page.', 'Create term');
  if (!confirmed) return null;
  showBusy();
  const sourceStrokes = elements.filter(el => {
    if (el?.type !== ELEMENT_TYPES.STROKE) return false;
    const tag = parseTag(el?.userData);
    return tag.kind === 'ref' && tag.id === refSymbolId;
  });
  return recoverOrphanAction(filePath, page, refSymbolId, sourceStrokes);
}

// REQ-010–013: a fresh term from plain ink (REQ-400).
async function runDefine(filePath: string, page: number, elements: any[], liveIds: Set<string>, view: ViewState): Promise<string | null> {
  showBusy();
  await ensureView(view);
  // REQ-142: defineAction (REQ-140/141) only accepts truly untagged strokes
  // and refuses outright on anything else — it has no notion of liveness.
  // A dead tag must be neutralized here (on strokes) or dropped (a lone
  // dead ≝ marker) before calling it, or it would wrongly refuse ink that
  // counts as ordinary.
  for (const el of elements) {
    if (el?.type === ELEMENT_TYPES.STROKE) {
      const tag = parseTag(el?.userData);
      if ((tag.kind === 'def' || tag.kind === 'defm' || tag.kind === 'defcontent') && !liveIds.has(tag.id)) {
        el.userData = '';
      }
    }
  }
  const freshElements = elements.filter(el => {
    if (el?.type === ELEMENT_TYPES.TEXT) {
      const tag = parseTag(el?.userData);
      if (tag.kind === 'defmark' && !liveIds.has(tag.id)) return false;
    }
    return true;
  });
  return defineAction(filePath, page, freshElements);
}

// REQ-040–048 (REQ-420/423): every stroke in the selection becomes the new
// name ink — a subset of the old strokes means "keep only this part" —
// except the term's own definition (REQ-117), left untouched if swept in.
async function runRedefine(filePath: string, page: number, elements: any[], symbolId: string, view: ViewState): Promise<string | null> {
  showBusy();
  await ensureView(view);
  // B-046: full disambiguating scan — catches a copy-pasted duplicate
  // before collecting refs to rewrite.
  const {table, duplicateDefs} = await ensureHealthy(filePath, {forceFullScan: true});
  if (!liveSymbolIds(table).has(symbolId)) return 'This term no longer exists — lasso it again.';
  // B-054 extension: the scan re-read every page's tags — clear stale
  // hit-rects note-wide (catches ink moved by hand).
  invalidateAllLoadedPages();
  const contentStrokes = elements.filter(el => {
    if (el?.type !== ELEMENT_TYPES.STROKE) return false;
    const tag = parseTag(el?.userData);
    return !(tag.kind === 'defcontent' && tag.id === symbolId);
  });
  // B-048/REQ-048: two physical copies of the term — refuse rather than guess
  // which is authoritative (guessing wrong corrupts both copies).
  const dupPages = duplicateDefs.get(symbolId);
  if (dupPages) return duplicateCopiesRefusal(dupPages, 'redefining');
  return renameAction(filePath, page, symbolId, contentStrokes, table);
}

// REQ-105–115 (REQ-430/433), and detaching (REQ-440, no confirmation).
async function runAssign(filePath: string, page: number, elements: any[], symbolId: string, detach: boolean, view: ViewState): Promise<string | null> {
  showBusy();
  await ensureView(view);
  // Same rationale as redefine (B-046).
  const {table, duplicateDefs} = await ensureHealthy(filePath, {forceFullScan: true});
  const liveIds = liveSymbolIds(table);
  if (!liveIds.has(symbolId)) return 'This term no longer exists — lasso it again.';
  invalidateAllLoadedPages();
  const dupPages = duplicateDefs.get(symbolId);
  if (dupPages) return duplicateCopiesRefusal(dupPages, 'assigning a definition'); // REQ-113
  if (detach) return assignDefinitionAction(filePath, page, symbolId, []);
  // REQ-105/115: anything lassoed that isn't the term's own name ink is the
  // definition — fresh ink, re-selected definition, or (REQ-142) ink left
  // behind by a different, now-gone term.
  const contentStrokes = elements.filter(el => {
    if (el?.type !== ELEMENT_TYPES.STROKE) return false;
    const tag = parseTag(el?.userData);
    if (tag.kind === 'unknown') return true;
    if (tag.kind === 'defcontent' && tag.id === symbolId) return true;
    if ((tag.kind === 'def' || tag.kind === 'defm' || tag.kind === 'defcontent') && tag.id !== symbolId) {
      return !liveIds.has(tag.id);
    }
    return false;
  });
  return assignDefinitionAction(filePath, page, symbolId, contentStrokes);
}

// REQ-070–078: the term's usages as a result list.
async function runUsages(filePath: string, symbolId: string, view: ViewState): Promise<string | null> {
  showBusy();
  await ensureView(view);
  const out = await showResultList(() => cachedUsages(filePath, symbolId), () => gatherUsages(filePath, symbolId));
  if (out.viewClosed) view.shown = false;
  return out.message;
}

// ---- sidebar button handler ------------------------------------------------

// CR-055 (REQ-460–500): the only toolbar button — opens the Terms picker,
// which inserts a reference or hands over to Find orphans / Repair terms.
export async function handleTermsButton(): Promise<void> {
  noteButtonPress();
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) { showBusyNotice('Busy — please wait.'); return; }
  // Extended watchdog: user may spend time browsing the picker.
  const watchdog = setTimeout(() => releaseBusy(busyToken), 300_000);
  let resultMessage: string | null = null;
  let viewShown = false;
  let next: 'orphans' | 'repair' | null = null;

  try {
    if (!(await ensureNotePermission())) return;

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
    await PluginManager.showPluginView();
    viewShown = true;

    // B-048: duplicate-definition detection is deliberately not checked here
    // — this doesn't force a full scan (kept fast per REQ-025), and inserting
    // a reference doesn't corrupt anything by itself; the actual risk
    // (redefine) is already caught where it matters.
    const {table: healedTable} = await ensureHealthy(filePath);

    console.log(`${LOG} Terms page=${page} build=${BUILD_TAG}`);
    const choice = await openPicker(healedTable.symbols); // REQ-500: opens even with none
    if (typeof choice === 'string') resultMessage = await insertReferenceAction(filePath, page, healedTable, choice);
    else if (choice) next = choice.action;
  } catch (e) {
    console.error(`${LOG} handleTermsButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039 revision 4: see handleTermOperationsButton — skip cleanup entirely if
    // a newer invocation has already taken over.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: don't close now if a result message is about to reuse
      // this same view — see handleTermOperationsButton's identical comment.
      // CR-055: a hand-over keeps the view open — no close/reopen flicker.
      if (viewShown && !resultMessage && !next) { try { await PluginManager.closePluginView(); } catch {} }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
  // CR-055: busy is released above, so these don't hit "Busy — please wait."
  if (next === 'orphans') await handleInspectOrphansButton();
  else if (next === 'repair') await handleRepairButton();
}

// ---- result lists (CR-001) ---------------------------------------------------

// Shows a result list — the cached one when there is one (REQ-240), else
// gathered fresh — until the user closes it, picks an entry (REQ-065:
// close, then jump), or hits Refresh (REQ-260: gather again, reshow). The
// plugin view must already be shown. `viewClosed` tells the caller its
// own cleanup mustn't close it a second time.
async function showResultList(
  cached: () => ResultList | undefined,
  gather: () => Promise<ResultList | string>,
): Promise<{message: string | null; viewClosed: boolean}> {
  let list = cached();
  for (;;) {
    if (!list) {
      showBusy();
      const gathered = await gather();
      if (typeof gathered === 'string') return {message: gathered, viewClosed: false};
      list = gathered;
    }
    const choice = await openResults(list);
    if (choice === null) return {message: null, viewClosed: false};
    if (choice === 'refresh') { list = undefined; continue; }
    // REQ-280 (CR-059): open the page and spotlight the picked reference.
    await jumpAndSpotlight(choice.jump, choice.rect);
    return {message: null, viewClosed: true};
  }
}

// ---- inspect-orphans sidebar button handler ---------------------------------

export async function handleInspectOrphansButton(): Promise<void> {
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) { showBusyNotice('Busy — please wait.'); return; }
  const watchdog = setTimeout(() => releaseBusy(busyToken), 300_000);
  let resultMessage: string | null = null;
  let viewShown = false;

  try {
    if (!(await ensureNotePermission())) return;

    const filePathRes: any = await PluginCommAPI.getCurrentFilePath();
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    const filePath = filePathRes.result as string;

    showBusy();
    await PluginManager.showPluginView();
    viewShown = true;

    console.log(`${LOG} sidebar "Inspect Orphans" fired build=${BUILD_TAG}`);
    const out = await showResultList(() => cachedOrphans(filePath), () => gatherOrphans(filePath));
    resultMessage = out.message;
    if (out.viewClosed) viewShown = false;
  } catch (e) {
    console.error(`${LOG} handleInspectOrphansButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039 revision 4: see handleTermOperationsButton — skip cleanup entirely if
    // a newer invocation has already taken over.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: don't close now if a result message is about to reuse
      // this same view — see handleTermOperationsButton's identical comment.
      if (viewShown && !resultMessage) {
        try { await PluginManager.closePluginView(); } catch {}
      }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
}

// ---- repair-terms sidebar button handler (CR-038) --------------------------

export async function handleRepairButton(): Promise<void> {
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) { showBusyNotice('Busy — please wait.'); return; }
  const watchdog = setTimeout(() => releaseBusy(busyToken), 300_000);
  let resultMessage: string | null = null;
  let viewShown = false;

  try {
    if (!(await ensureNotePermission())) return;

    const filePathRes: any = await PluginCommAPI.getCurrentFilePath();
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') {
      resultMessage = 'Cannot get current file path.'; return;
    }
    const filePath = filePathRes.result as string;

    showBusy();
    await PluginManager.showPluginView();
    viewShown = true;

    console.log(`${LOG} sidebar "Repair Terms" fired build=${BUILD_TAG}`);
    // REQ-160/161: same forceFullScan pass other operations only ever run
    // as a side effect (B-046/B-053/REQ-142) — triggered here directly,
    // on demand, with nothing else going on.
    const {table: repaired} = await ensureHealthy(filePath, {forceFullScan: true});
    // REQ-162 (CR-058): every reference that lost its link gets it back.
    await relinkLostReferences(filePath, repaired);
    // REQ-164 (CR-060): every term gets its ink preview back.
    await repairPreviews(filePath, repaired);
    // B-068: without this, ink moved by hand stays invisible to tap
    // detection at its new position (and wrongly still reacts at its
    // old one) even after this button claims to have repaired things —
    // same invalidation the Redefine/Assign Definition branches already
    // do after their own forced scan (DECISIONS.md 2026-08-03, B-054).
    invalidateAllLoadedPages();
    // B-069: deliberately one neutral message regardless of whether
    // ensureHealthy's own table-level `changed` flag is true — that flag
    // only reflects the SymbolTable's own stored fields, not whether the
    // (always-run, never-diffed) cache clear above actually mattered, so
    // it can't honestly report "nothing needed fixing" either way.
    resultMessage = 'Term and reference tracking has been rechecked and refreshed.';
  } catch (e) {
    console.error(`${LOG} handleRepairButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039 revision 4: see handleTermOperationsButton — skip cleanup entirely if
    // a newer invocation has already taken over.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: don't close now if a result message is about to reuse
      // this same view — see handleTermOperationsButton's identical comment.
      if (viewShown && !resultMessage) {
        try { await PluginManager.closePluginView(); } catch {}
      }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
}
