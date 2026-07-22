import {SymbolRecord} from '../model/types';

type Mode = 'idle' | 'busy' | 'picker';

interface PickerState {
  mode: Mode;
  symbols: SymbolRecord[];
  // Set fresh each time the picker opens (B-017): appended to preview image
  // URIs so React Native's image cache reloads from disk instead of
  // serving a stale decode from before a rename overwrote the same file.
  cacheBust: number;
}

let state: PickerState = {mode: 'idle', symbols: [], cacheBust: 0};
let _listener: (() => void) | null = null;
let _resolve: ((id: string | null) => void) | null = null;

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
  setState({mode: 'picker', symbols, cacheBust: Date.now()});
  return new Promise(resolve => { _resolve = resolve; });
}

// Called from App.tsx when the user taps a symbol row or Cancel.
export function selectSymbol(id: string | null): void {
  const resolve = _resolve;
  _resolve = null;
  setIdle();
  resolve?.(id);
}
