import {SymbolRecord} from '../model/types';

type Mode = 'idle' | 'busy' | 'picker' | 'message';

interface PickerState {
  mode: Mode;
  symbols: SymbolRecord[];
  // Set fresh each time the picker opens (B-017): appended to preview image
  // URIs so React Native's image cache reloads from disk instead of
  // serving a stale decode from before a rename overwrote the same file.
  cacheBust: number;
  message: string;
}

let state: PickerState = {mode: 'idle', symbols: [], cacheBust: 0, message: ''};
let _listener: (() => void) | null = null;
let _resolve: ((id: string | null) => void) | null = null;
let _resolveMessage: (() => void) | null = null;

function setState(next: Partial<PickerState>) {
  state = {...state, ...next};
  _listener?.();
}

export function getPickerState(): PickerState { return state; }

export function setPickerListener(fn: (() => void) | null): void { _listener = fn; }

export function showBusy(): void { setState({mode: 'busy', symbols: []}); }

export function setIdle(): void { setState({mode: 'idle', symbols: []}); }

// Show the symbol picker and return a Promise that resolves with the chosen
// symbol id, or null if the user cancels.
export function openPicker(symbols: SymbolRecord[]): Promise<string | null> {
  console.log(`[B-038-diag] openPicker called, symbols=${symbols.length}, had prior _resolve=${_resolve !== null}`);
  setState({mode: 'picker', symbols, cacheBust: Date.now()});
  return new Promise(resolve => { _resolve = resolve; });
}

// Called from App.tsx when the user taps a symbol row or Cancel.
export function selectSymbol(id: string | null): void {
  console.log(`[B-038-diag] selectSymbol called id=${id}, _resolve is ${_resolve === null ? 'null' : 'set'}`);
  const resolve = _resolve;
  _resolve = null;
  setIdle();
  resolve?.(id);
}

// Show a result/info message in the plugin's own view (not a native dialog —
// tapping a native dialog's OK button with the pen leaves a stray ink mark on
// the page underneath, B-026/B-036) and return a Promise that resolves once
// the user dismisses it.
export function showMessage(text: string): Promise<void> {
  setState({mode: 'message', message: text});
  return new Promise(resolve => { _resolveMessage = resolve; });
}

// Called from App.tsx when the user taps the message's OK button.
export function dismissMessage(): void {
  const resolve = _resolveMessage;
  _resolveMessage = null;
  setIdle();
  resolve?.();
}
