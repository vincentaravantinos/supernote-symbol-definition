import {PluginManager} from 'sn-plugin-lib';
import {SymbolRecord} from '../model/types';
import type {ResultList, ScreenRect} from './resultLists';
import type {TermOp, TermOpOption} from './termOperations';

export type Mode = 'idle' | 'busy' | 'picker' | 'message' | 'confirm' | 'highlight' | 'notice' | 'results' | 'choice';

// CR-001: what the user did with a result list.
// CR-059: an entry carries its reference's screen rect, to spotlight it.
export type ResultChoice = {jump: number; rect: ScreenRect} | 'refresh' | null;

// CR-055: the Terms picker — a term's id, one of its two buttons, or null.
export type PickerChoice = string | {action: 'orphans' | 'repair'} | null;

export interface HighlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PickerState {
  mode: Mode;
  symbols: SymbolRecord[];
  // Set fresh each time the picker opens (B-017): appended to preview image
  // URIs so React Native's image cache reloads from disk instead of
  // serving a stale decode from before a rename overwrote the same file.
  cacheBust: number;
  message: string;
  // CR-025: 1 rect (symbol's own ink) or 2 (own ink + definition content).
  highlightRects: HighlightRect[];
  // Label for the 'confirm' mode's affirmative button — the action being
  // confirmed differs per caller (e.g. "Create definition", "OK"), unlike
  // Cancel which is always the same.
  confirmLabel: string;
  results: ResultList | null;
  // CR-054: the Term Operations choice (REQ-370).
  choices: TermOpOption[];
}

let state: PickerState = {mode: 'idle', symbols: [], cacheBust: 0, message: '', highlightRects: [], confirmLabel: 'OK', results: null, choices: []};
let _listener: (() => void) | null = null;
let _resolve: ((choice: PickerChoice) => void) | null = null;
let _resolveMessage: (() => void) | null = null;
let _resolveConfirm: ((result: boolean) => void) | null = null;
let _resolveHighlight: (() => void) | null = null;
let _resolveResults: ((choice: ResultChoice) => void) | null = null;
let _resolveChoice: ((op: TermOp | null) => void) | null = null;

// Bumped whenever a different pop-up (mode) is shown — tells a pending
// reassertPenBlock re-send that its pop-up was replaced (B-078).
let _shownSeq = 0;

function setState(next: Partial<PickerState>) {
  if (next.mode !== undefined && next.mode !== state.mode) _shownSeq++;
  state = {...state, ...next};
  _listener?.();
}

export function getPickerState(): PickerState { return state; }

// B-022 recurrence, 2026-07-30: confirmed on-device that showBusy() (and
// any other setState call) can happen before App.tsx's component has
// finished mounting and registered its listener here — on a cold
// plugin-process start, mounting can take upward of 20s, and every
// state change before that point was previously just lost (nothing was
// listening, so nothing re-rendered). Sync immediately on registration —
// the component's own first render already reads getPickerState() fresh,
// but the *native* reveal needs the render commit to actually happen,
// which needs this callback to fire at least once. Confirmed this is not
// specific to any one call site — it's whichever operation happens to be
// the first one in a fresh process, regardless of which button it is.
export function setPickerListener(fn: (() => void) | null): void {
  _listener = fn;
  fn?.();
}

export function showBusy(): void { setState({mode: 'busy', symbols: [], message: 'Working…'}); }

export function setIdle(): void { setState({mode: 'idle', symbols: []}); }

// CR-017: update the busy indicator's own sub-text (e.g. page-by-page
// scan progress) without changing anything else about its state. No-op
// unless the UI is actually showing the busy indicator right now — safe
// to call unconditionally from deep inside a scan that may or may not be
// running under a visible busy indicator.
export function updateBusyText(text: string): void {
  if (state.mode === 'busy') setState({message: text});
}

// Show the Terms picker (CR-055) and return a Promise that resolves with the
// chosen term's id, Find orphans / Repair terms, or null if cancelled.
export function openPicker(symbols: SymbolRecord[]): Promise<PickerChoice> {
  setState({mode: 'picker', symbols, cacheBust: Date.now()});
  return new Promise(resolve => { _resolve = resolve; });
}

// B-078: the host blocks the pen under our view on showPluginView, then
// lifts the block when its touch-region logic detects our content — a pen
// tap on a pop-up would also land as ink on the page. Re-send
// showPluginView once the pop-up is laid out, and again 300 ms later for a
// detection that comes after; never once that pop-up is gone (a late
// showPluginView would reopen an empty view).
export function reassertPenBlock(mode: Mode): void {
  if (state.mode !== mode) return;
  const seq = _shownSeq;
  const send = () => {
    if (state.mode === mode && _shownSeq === seq) PluginManager.showPluginView().catch(() => {});
  };
  send();
  setTimeout(send, 300);
}

// Called from App.tsx when the user taps a symbol row or Cancel.
export function selectSymbol(id: string | null): void {
  const resolve = _resolve;
  _resolve = null;
  setIdle();
  resolve?.(id);
}

// CR-055: the picker's Find orphans / Repair terms buttons.
export function chooseAction(action: 'orphans' | 'repair'): void {
  const resolve = _resolve;
  _resolve = null;
  setIdle();
  resolve?.({action});
}

// Show a result/info message in the plugin's own view (not a native dialog —
// tapping a native dialog's OK button with the pen leaves a stray ink mark on
// the page underneath, B-026/B-036) and return a Promise that resolves once
// the user dismisses it.
export function showMessage(text: string): Promise<void> {
  setState({mode: 'message', message: text});
  return new Promise(resolve => { _resolveMessage = resolve; });
}

// CR-021: a purely informational, self-dismissing notice — no button, no
// promise to await. The caller (index.ts's showBusyNotice) owns clearing
// it via its own timer, checking the mode is still 'notice' first so a
// newer operation that has since taken over isn't clobbered.
export function showNotice(text: string): void {
  setState({mode: 'notice', message: text});
}

// Called from App.tsx when the user taps the message's OK button.
export function dismissMessage(): void {
  const resolve = _resolveMessage;
  _resolveMessage = null;
  setIdle();
  resolve?.();
}

// Show a yes/no confirmation in the plugin's own view (CR-004) and return a
// Promise that resolves true (confirmed) or false (cancelled). confirmLabel
// names the affirmative action (e.g. "Create definition", "OK") — Cancel is
// always the same, but what confirming actually does varies per caller.
export function showConfirm(text: string, confirmLabel = 'OK'): Promise<boolean> {
  setState({mode: 'confirm', message: text, confirmLabel});
  return new Promise(resolve => { _resolveConfirm = resolve; });
}

// Called from App.tsx when the user taps the confirm button or Cancel.
export function resolveConfirm(result: boolean): void {
  const resolve = _resolveConfirm;
  _resolveConfirm = null;
  setIdle();
  resolve?.(result);
}

// Show the go-to-definition highlight frame(s) as a plugin-view overlay
// (CR-018; CR-025: 1 or 2 rects) and return a Promise that resolves once
// dismissed (tap anywhere, or an external dismissHighlightIfShowing()
// preemption).
export function showHighlight(rects: HighlightRect[]): Promise<void> {
  setState({mode: 'highlight', highlightRects: rects});
  return new Promise(resolve => { _resolveHighlight = resolve; });
}

// CR-001: show a result list (orphans or usages) and resolve with the
// user's choice: an entry's page to jump to, a refresh, or null (closed).
export function openResults(results: ResultList): Promise<ResultChoice> {
  setState({mode: 'results', results, cacheBust: Date.now()});
  return new Promise(resolve => { _resolveResults = resolve; });
}

// CR-054: show the operations a selection offers; resolves with the chosen
// one, or null when closed (REQ-380/390).
export function openChoice(choices: TermOpOption[]): Promise<TermOp | null> {
  setState({mode: 'choice', choices});
  return new Promise(resolve => { _resolveChoice = resolve; });
}

// Called from App.tsx when the user taps an operation or Cancel.
export function chooseOperation(op: TermOp | null): void {
  const resolve = _resolveChoice;
  _resolveChoice = null;
  setIdle();
  resolve?.(op);
}

// Called from App.tsx when the user taps an entry, Refresh, or Close.
export function chooseResult(choice: ResultChoice): void {
  const resolve = _resolveResults;
  _resolveResults = null;
  setIdle();
  resolve?.(choice);
}

// Called from App.tsx on tap, or from highlightManager.ts when a different
// operation preempts a still-showing highlight. Safe to call when nothing is
// pending/showing (mirrors cancelPending()'s tolerance).
export function dismissHighlight(): void {
  const resolve = _resolveHighlight;
  _resolveHighlight = null;
  setIdle();
  resolve?.();
}

// True while something is genuinely waiting on a tap right now (B-039):
// the one condition that makes a torn-down view provably unrecoverable
// (nothing can ever resolve `_resolve`/`_resolveMessage`/`_resolveConfirm`
// again once the view is gone) — as opposed to still-running background
// work, which isn't gated by view visibility and may yet finish on its own.
export function isAwaitingInput(): boolean {
  return _resolve !== null || _resolveMessage !== null || _resolveConfirm !== null || _resolveHighlight !== null || _resolveResults !== null || _resolveChoice !== null;
}

// Called by the toolbar handlers in src/index.ts (B-039) when a new press
// finds the previous invocation specifically caught awaiting the
// picker/message — the native host tears down the plugin's view on its
// own (e.g. on screen sleep) without telling our JS, orphaning that wait
// forever since nothing can ever tap a row or OK again once the view is
// gone. Resolve whatever's pending as a cancellation, same as the user
// tapping Cancel/OK, so the caller's await unblocks and its own cleanup
// runs instead of hanging indefinitely. Safe to call when nothing is
// pending.
export function cancelPending(): void {
  const resolve = _resolve;
  _resolve = null;
  const resolveMessage = _resolveMessage;
  _resolveMessage = null;
  const resolveConfirm = _resolveConfirm;
  _resolveConfirm = null;
  const resolveHighlight = _resolveHighlight;
  _resolveHighlight = null;
  const resolveResults = _resolveResults;
  _resolveResults = null;
  const resolveChoice = _resolveChoice;
  _resolveChoice = null;
  setIdle();
  resolve?.(null);
  resolveMessage?.();
  resolveConfirm?.(false);
  resolveHighlight?.();
  resolveResults?.(null);
  resolveChoice?.(null);
}
