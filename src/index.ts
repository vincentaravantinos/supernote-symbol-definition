import {PluginCommAPI, PluginManager, PluginFileAPI} from 'sn-plugin-lib';
import {
  BTN_DEFINE_ID, BTN_DEFINE_NAME, BTN_USAGES_ID, BTN_ASSIGN_ID,
  BUILD_TAG, LOG, ELEMENT_TYPES, PERM_FILE_READ,
} from './constants';
import {acquireBusy, isBusy, isCurrent, releaseBusy} from './logic/busy';
import {parseTag} from './utils/tags';
import {defineAction} from './logic/defineAction';
import {useSymbolAction} from './logic/useSymbolAction';
import {renameAction} from './logic/renameAction';
import {assignDefinitionAction} from './logic/assignDefinitionAction';
import {ensureHealthy, resolveMovedDefinition, liveSymbolIds} from './logic/symbolTable';
import {SymbolTable} from './model/types';
import {resolveSymbolElementsOnPage} from './logic/resolve';
import {openResults, showBusy, setIdle, showMessage, showConfirm, showNotice, getPickerState, cancelPending, isAwaitingInput} from './logic/pickerBridge';
import {navigateToDefinition, showHighlightAndAwaitDismiss, showSymbolSpotlightAndAwaitDismiss, preemptPending} from './logic/highlightManager';
import {hitTest, hitTestOrphan, hitTestDef, ensurePageLoaded, invalidatePage, invalidateAllLoadedPages} from './logic/refRectCache';
import {markOrphanInstance} from './logic/orphanWarning';
import {ResultList, cachedOrphans, cachedUsages, gatherOrphans, gatherUsages} from './logic/resultLists';
import {recoverOrphanAction} from './logic/recoverOrphanAction';
import {ensureNotePermission, hasPermissions} from './logic/permissions';

// Shows a result/info message in the plugin's own view rather than a native
// dialog — a pen tap on a native dialog's OK button leaks through as a stray
// ink stroke on the page underneath (B-026/B-036).
// State update before showPluginView(), same as showBusy() elsewhere
// (SDK_DOC.md "showPluginView()'s return value doesn't guarantee a visible
// refresh") — otherwise the reveal can paint the stale pre-message content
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

// ---- selection helpers ------------------------------------------------------

// True if the lasso contains any TD_REF strokes (and no def strokes).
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

// Return the symbolId of any ink already tagged as belonging to an existing
// symbol — its TD_DEF/TD_DEFM own ink, its TD_DEFCONTENT definition content
// (CR-025), or its ≝ marker (a TEXT element tagged TD_DEFMARK) — found in
// the lasso, or null if none is present. REQ-040: any of these identifies
// "this selection concerns symbol X" so the user doesn't need to think
// about precisely which part of a symbol they lassoed.
function findDefSymbolId(elements: any[]): string | null {
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (el?.type === ELEMENT_TYPES.STROKE && (tag.kind === 'def' || tag.kind === 'defm' || tag.kind === 'defcontent')) return tag.id;
    if (el?.type === ELEMENT_TYPES.TEXT && tag.kind === 'defmark') return tag.id;
  }
  return null;
}

// CR-025: distinct symbol ids whose own ink (def/defm), definition content
// (defcontent), or ≝ marker is present in the lasso — used by Assign
// Definition to Symbol (REQ-111) to detect a selection spanning more than
// one symbol. Deliberately matches on name/content ink alone too, same as
// findDefSymbolId (singular, used by (Re)Define/Find Usages) — confirmed
// with the user this is intentional: selecting only a symbol's own ink (no
// marker) still resolves that symbol, and since none of that ink counts as
// content (REQ-105 excludes it), it falls into the REQ-112/REQ-116
// refuse-or-confirm-unassign branch like any other contentStrokes-empty
// selection.
function findDefSymbolIds(elements: any[]): string[] {
  const ids = new Set<string>();
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (el?.type === ELEMENT_TYPES.STROKE && (tag.kind === 'def' || tag.kind === 'defm' || tag.kind === 'defcontent')) ids.add(tag.id);
    if (el?.type === ELEMENT_TYPES.TEXT && tag.kind === 'defmark') ids.add(tag.id);
  }
  return Array.from(ids);
}

// CR-004: distinct symbol ids referenced by the lasso's own ref-tagged
// stroke elements (a selection isGoToSelection already confirmed is
// reference-only, no def content).
function findRefSymbolIds(elements: any[]): string[] {
  const ids = new Set<string>();
  for (const el of elements) {
    if (el?.type !== ELEMENT_TYPES.STROKE) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind === 'ref') ids.add(tag.id);
  }
  return Array.from(ids);
}

// ---- motion listener --------------------------------------------------------

let _motionPage = -1;
let _motionFile: string | null = null;
let _highlightInFlight = false;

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
  }
}

// Called from index.js for every ACTION_UP with toolType=1 (finger).
// By action=1 the gesture is complete and the native element list is stable.
// If the page changed since action=0 it was a navigation gesture — skip entirely.
export async function onMotionUp(x: number, y: number): Promise<void> {
  if (_highlightInFlight) {
    console.log(`${LOG} [B-070] onMotionUp: _highlightInFlight guard bailed`);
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
  if (!hit) {
    // CR-019: mark only the specific orphaned reference that was tapped,
    // not a whole-page scan. Every touch runs through this listener
    // regardless of what it hits (B-027) — including taps on the
    // plugin's own picker/message rows, whose fixed screen position can
    // coincidentally overlap a cached orphan rect from the underlying
    // page. Skip while something else is busy so this never races a
    // foreground operation's own native writes.
    const orphanHit = !isBusy() && hitTestOrphan(page, x, y);
    console.log(`${LOG} [B-071] onMotionUp: hitTestOrphan ${orphanHit ? `matched ref=${orphanHit.refId} sym=${orphanHit.symbolId}` : 'missed'} isBusy=${isBusy()}`);
    if (orphanHit) {
      // REQ-055: this symbol is already known gone (removed from the
      // table by an earlier scan) — hitTest above can never match it
      // again, so without this branch showing its own message, a
      // reference could permanently lose the "term no longer exists"
      // message on every tap after the first time the table forgot it,
      // even though the marker keeps getting (harmlessly) re-checked.
      // insertWarnText (via markOrphanInstance) already no-ops on an
      // existing marker (REQ-052), so calling it every tap is safe.
      _highlightInFlight = true;
      (async () => {
        const busyToken = acquireBusy();
        if (busyToken === false) return; // another operation in progress — skip this tap
        showBusy();
        try { await PluginManager.showPluginView(); } catch {}
        try {
          await markOrphanInstance(filePath, page, orphanHit.symbolId, orphanHit.refId, orphanHit.strokeNumInPages);
        } catch (e) {
          console.error(`${LOG} markOrphanInstance error`, e);
        } finally {
          releaseBusy(busyToken);
        }
        await showResultMessage('This term no longer exists.', true);
      })().finally(() => { _highlightInFlight = false; });
      return;
    }

    // CR-025 (REQ-109/110): tapping a symbol's own ink directly, not a
    // reference to it — same spotlight as "Go to definition", no
    // navigation needed (already on the page).
    const defHit = !isBusy() && hitTestDef(page, x, y);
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

// ---- lasso button handler --------------------------------------------------

export async function handleLassoButton(buttonId: number): Promise<void> {
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) return; // already processing — running op's busy view is visible
  const watchdog = setTimeout(() => releaseBusy(busyToken), 60_000);
  let viewShown = false;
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
    console.log(`${LOG} button=${buttonId} page=${page} elements=${elements.length} types=${JSON.stringify(typeCounts)} build=${BUILD_TAG}`);

    try {
      if (buttonId === BTN_DEFINE_ID) {
        if (isGoToSelection(elements)) {
          const refSymbolIds = findRefSymbolIds(elements);
          if (refSymbolIds.length > 1) {
            resultMessage = 'Lasso references to only one term at a time to recover an orphaned term.';
          } else {
            const [refSymbolId] = refSymbolIds;
            const {table: refTable} = await ensureHealthy(filePath);
            if (refTable.symbols.find(s => s.id === refSymbolId)) {
              // REQ-095: still a live symbol — nothing to recover here.
              resultMessage = 'This is a reference, not a term — tap it with your finger to jump to the term instead.';
            } else {
              // REQ-096: orphaned — confirm before creating anything. Show
              // the view now so the confirm dialog is actually visible (it
              // stays open for the busy overlay below too if confirmed —
              // no close/reopen needed in between).
              try { await PluginManager.showPluginView(); viewShown = true; } catch {}
              const confirmed = await showConfirm('This action will recreate that term next to this reference.', 'Create term');
              if (confirmed) {
                showBusy();
                const sourceStrokes = elements.filter(el => {
                  if (el?.type !== ELEMENT_TYPES.STROKE) return false;
                  const tag = parseTag(el?.userData);
                  return tag.kind === 'ref' && tag.id === refSymbolId;
                });
                resultMessage = await recoverOrphanAction(filePath, page, refSymbolId, sourceStrokes);
              }
            }
          }
        } else {
          // REQ-142: determine every symbol id this selection's tags point
          // at, then (if any) heal/scan before deciding define vs redefine —
          // a tag whose symbol is actually gone must not be treated as
          // "belongs to an existing symbol" (REQ-040), so liveness has to be
          // known before this decision, not just before the write.
          const rawIds = findDefSymbolIds(elements);
          let symbolId: string | null = null;
          let healedTable: SymbolTable | null = null;
          let duplicateDefs: Map<string, number[]> = new Map();
          let proceed = true;
          let contentStrokes: any[] = [];
          let liveIds: Set<string> = new Set();

          if (rawIds.length > 0) {
            // Show busy view immediately so the user gets feedback before the scan below.
            showBusy();
            try { await PluginManager.showPluginView(); viewShown = true; } catch {}
            // B-046: force the full disambiguating scan whenever the
            // selection touches any def-ish tag — needed both to catch a
            // cross-page copy-pasted duplicate before collecting refs to
            // rewrite, and (REQ-142) to know reliably which of these ids,
            // if any, still have a live definition. Resequenced earlier than
            // before so a dead tag can't short-circuit ahead of it.
            const healthy = await ensureHealthy(filePath, {forceFullScan: true});
            healedTable = healthy.table;
            duplicateDefs = healthy.duplicateDefs;
            liveIds = liveSymbolIds(healedTable);
            const liveRawIds = rawIds.filter(id => liveIds.has(id));

            // REQ-118 (B-053): more than one *still-live* symbol touched by
            // this selection is a genuine conflict — a dead id no longer
            // counts (REQ-142).
            if (liveRawIds.length > 1) {
              resultMessage = 'Lasso one term\'s ink at a time to redefine it.';
              proceed = false;
            } else if (liveRawIds.length === 1) {
              [symbolId] = liveRawIds;
              // B-054 extension: this scan already re-read every page's tags
              // fresh — piggyback on that cost to clear stale hit-rects
              // note-wide (catches ink moved by hand, cheap since it's just
              // in-memory Map/Set deletes).
              invalidateAllLoadedPages();
              // Redefine: every stroke in the selection is the new name ink,
              // tagged or not — a subset of old tagged strokes means "keep
              // only this part"; untagged strokes are fresh ink; both can be
              // mixed. REQ-117: except the symbol's own definition content
              // (CR-025) — if swept in, it's left untouched, not converted
              // into name ink. REQ-142: a defcontent tag for a *different*,
              // now-dead symbol doesn't count — that ink is ordinary now and
              // does become part of the new name ink.
              contentStrokes = elements.filter(el => {
                if (el?.type !== ELEMENT_TYPES.STROKE) return false;
                const tag = parseTag(el?.userData);
                return !(tag.kind === 'defcontent' && tag.id === symbolId);
              });
              if (contentStrokes.length === 0) {
                resultMessage =
                  `You pressed ${BTN_DEFINE_NAME} on an already-defined term. This lets you rename it, ` +
                  'but you haven\'t selected any new name — lasso the new (or kept) ink together with ' +
                  'the ≝ marker and try again.';
                proceed = false;
              }
              // No confirmation dialog — the underline + ≝ marker (and the
              // button name itself) already make it
              // clear this redefines existing content. An earlier version
              // asked for confirmation here; dropped as redundant, and it
              // also sidesteps a pen/EMR-vs-touch quirk where tapping a
              // native dialog's buttons with the pen left a stray mark on
              // the page underneath (B-026, DECISIONS.md 2026-07-22).
            }
            // else: every tagged id in the selection is dead (REQ-142) —
            // symbolId stays null and this falls through to a fresh define
            // below, exactly like an untagged selection.
          }

          if (proceed) {
            if (!viewShown) {
              // Plain fresh define (no tags at all) skipped the scan above,
              // so busy/view haven't been shown yet.
              showBusy();
              try { await PluginManager.showPluginView(); viewShown = true; } catch {}
            }
            if (symbolId) {
              // B-048/REQ-048: more than one physical definition for this
              // symbol is a genuine conflict — refuse rather than guess
              // which copy is authoritative (confirmed on-device: guessing
              // wrong corrupts both copies).
              const dupPages = duplicateDefs.get(symbolId);
              if (dupPages) {
                resultMessage = `This term has more than one physical copy (pages ${dupPages.map(p => p + 1).join(', ')}) — delete all but one before redefining.`;
              } else {
                resultMessage = await renameAction(filePath, page, symbolId, contentStrokes, healedTable!);
              }
            } else {
              // REQ-142: defineAction (REQ-140/141) only accepts truly
              // untagged strokes and refuses outright on anything else — it
              // has no notion of liveness. A dead tag found above must be
              // neutralized here (on strokes) or dropped (a lone dead ≝
              // marker, which never becomes part of any definition's ink
              // anyway) before calling it, or it would wrongly refuse ink
              // this operation just decided counts as ordinary.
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
              resultMessage = await defineAction(filePath, page, freshElements);
            }
          }
        }
      } else if (buttonId === BTN_USAGES_ID) {
        const symbolId = findDefSymbolId(elements);
        if (!symbolId) {
          resultMessage = 'Lasso a term\'s own ink (including its ≝ marker) and try again.';
        } else {
          showBusy();
          try { await PluginManager.showPluginView(); viewShown = true; } catch {}
          const out = await showResultList(() => cachedUsages(filePath, symbolId), () => gatherUsages(filePath, symbolId));
          resultMessage = out.message;
          if (out.viewClosed) viewShown = false;
        }
      } else if (buttonId === BTN_ASSIGN_ID) {
        const rawIds = findDefSymbolIds(elements);
        if (rawIds.length === 0) {
          resultMessage = 'Lasso a term\'s own ink together with its ≝ marker, plus the ink meant to become its definition, and try again.';
        } else {
          showBusy();
          try { await PluginManager.showPluginView(); viewShown = true; } catch {}
          // Same rationale as redefine (B-046): force the full disambiguating
          // scan so a duplicate definition is caught before assigning
          // content — also (REQ-142) needed to know which of these tagged
          // ids, if any, still have a live definition.
          const {table: healedTable, duplicateDefs} = await ensureHealthy(filePath, {forceFullScan: true});
          const liveIds = liveSymbolIds(healedTable);
          const liveRawIds = rawIds.filter(id => liveIds.has(id));

          if (liveRawIds.length === 0) {
            // REQ-142: every tagged id in the selection is dead — no
            // different than a selection with no marker at all.
            resultMessage = 'Lasso a term\'s own ink together with its ≝ marker, plus the ink meant to become its definition, and try again.';
          } else if (liveRawIds.length > 1) {
            resultMessage = 'Lasso one term\'s marker at a time to assign its definition.';
          } else {
            const [symbolId] = liveRawIds;
            // REQ-105/REQ-115: anything lassoed that isn't the symbol's own
            // name ink counts as content — fresh ink, previously-assigned
            // content the user re-selected, or (REQ-142) ink left behind by
            // a different, now-dead symbol. The live symbol's own def/defm
            // ink is excluded even if swept into the selection.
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
            // B-054 extension: same rationale as the redefine call site above.
            invalidateAllLoadedPages();
            const dupPages = duplicateDefs.get(symbolId);
            if (dupPages) {
              // REQ-113 — same message style as REQ-048's redefine refusal.
              resultMessage = `This term has more than one physical copy (pages ${dupPages.map(p => p + 1).join(', ')}) — delete all but one before assigning a definition.`;
            } else if (contentStrokes.length === 0) {
              const existingContent = await resolveSymbolElementsOnPage(filePath, page, symbolId, ['defcontent']);
              if (existingContent.length === 0) {
                resultMessage = 'Lasso some ink to become the definition, alongside the ≝ marker.';
              } else {
                const confirmed = await showConfirm('This will unassign the definition for that term.', 'OK');
                if (confirmed) {
                  showBusy();
                  resultMessage = await assignDefinitionAction(filePath, page, symbolId, []);
                }
              }
            } else {
              resultMessage = await assignDefinitionAction(filePath, page, symbolId, contentStrokes);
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
      if (viewShown && !resultMessage) {
        try { await PluginManager.closePluginView(); } catch {}
      }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
}

// ---- sidebar button handler ------------------------------------------------

export async function handleSidebarButton(): Promise<void> {
  cleanupOrphanedPicker();
  preemptPending(); // CR-018/B-064 — see preemptPending()'s own comment (highlightManager.ts)
  const busyToken = acquireBusy();
  if (busyToken === false) { showBusyNotice('Busy — please wait.'); return; }
  // Extended watchdog: user may spend time browsing the picker.
  const watchdog = setTimeout(() => releaseBusy(busyToken), 300_000);
  let resultMessage: string | null = null;
  let viewShown = false;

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

    console.log(`${LOG} sidebar "Use Symbol" fired page=${page} build=${BUILD_TAG}`);
    resultMessage = await useSymbolAction(filePath, page, healedTable);
  } catch (e) {
    console.error(`${LOG} handleSidebarButton error`, e);
    resultMessage = 'An error occurred.';
  } finally {
    clearTimeout(watchdog);
    // B-039 revision 4: see handleLassoButton — skip cleanup entirely if
    // a newer invocation has already taken over.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: don't close now if a result message is about to reuse
      // this same view — see handleLassoButton's identical comment.
      if (viewShown && !resultMessage) { try { await PluginManager.closePluginView(); } catch {} }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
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
    try { await PluginManager.closePluginView(); } catch {}
    const res: any = await PluginCommAPI.jumpToPage(choice.jump);
    if (!res?.success) console.error(`${LOG} showResultList: jumpToPage(${choice.jump}) failed`, res);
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
    // B-039 revision 4: see handleLassoButton — skip cleanup entirely if
    // a newer invocation has already taken over.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: don't close now if a result message is about to reuse
      // this same view — see handleLassoButton's identical comment.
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
    await ensureHealthy(filePath, {forceFullScan: true});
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
    // B-039 revision 4: see handleLassoButton — skip cleanup entirely if
    // a newer invocation has already taken over.
    if (isCurrent(busyToken)) {
      releaseBusy(busyToken);
      setIdle();
      // B-057: don't close now if a result message is about to reuse
      // this same view — see handleLassoButton's identical comment.
      if (viewShown && !resultMessage) {
        try { await PluginManager.closePluginView(); } catch {}
      }
    }
  }

  if (resultMessage) await showResultMessage(resultMessage, viewShown);
}
