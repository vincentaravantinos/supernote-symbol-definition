import {SymbolRecord, OrphanGroup} from '../model/types';

type Mode = 'idle' | 'busy' | 'picker' | 'orphans';

interface PickerState {
  mode: Mode;
  symbols: SymbolRecord[];
  orphans: OrphanGroup[];
}

let state: PickerState = {mode: 'idle', symbols: [], orphans: []};
let _listener: (() => void) | null = null;
let _resolve: ((id: string | null) => void) | null = null;
let _resolveOrphans: (() => void) | null = null;

function setState(next: Partial<PickerState>) {
  state = {...state, ...next};
  _listener?.();
}

export function getPickerState(): PickerState { return state; }

export function setPickerListener(fn: (() => void) | null): void { _listener = fn; }

export function showBusy(): void { setState({mode: 'busy', symbols: [], orphans: []}); }

export function setIdle(): void { setState({mode: 'idle', symbols: [], orphans: []}); }

// Show the symbol picker and return a Promise that resolves with the chosen
// symbol id, or null if the user cancels.
export function openPicker(symbols: SymbolRecord[]): Promise<string | null> {
  setState({mode: 'picker', symbols, orphans: []});
  return new Promise(resolve => { _resolve = resolve; });
}

// Called from App.tsx when the user taps a symbol row or Cancel.
export function selectSymbol(id: string | null): void {
  const resolve = _resolve;
  _resolve = null;
  setIdle();
  resolve?.(id);
}

// Show the read-only orphaned-references list and return a Promise that
// resolves once the user dismisses it. No selection — nothing to act on here.
export function openOrphansList(groups: OrphanGroup[]): Promise<void> {
  setState({mode: 'orphans', symbols: [], orphans: groups});
  return new Promise(resolve => { _resolveOrphans = resolve; });
}

// Called from App.tsx when the user presses Close on the orphans list.
export function dismissOrphans(): void {
  const resolve = _resolveOrphans;
  _resolveOrphans = null;
  setIdle();
  resolve?.();
}
