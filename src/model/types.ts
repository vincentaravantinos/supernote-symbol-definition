// One reference instance's location hint (page is a hint — always verify by tag).
export interface RefLocation {
  page: number;
  refId: string;
}

// One symbol entry in the symbol table.
export interface SymbolRecord {
  id: string;
  defPage: number; // hint — may be stale if user inserted/deleted pages
  refs: RefLocation[];
  previewPath?: string; // absolute path to the lasso-preview PNG, if captured
}

// Full symbol table, stored as SD_TABLE: + JSON in a text element on page 0.
export interface SymbolTable {
  v: number;
  symbols: SymbolRecord[];
}

// References found tagged with a symbol id that has no matching definition
// anywhere in the note (found by a full-note tag scan, not the stored table).
export interface OrphanGroup {
  symbolId: string;
  refs: RefLocation[];
}

// Stroke data captured from an existing element, ready for re-insertion.
export interface SerializedStroke {
  thickness: number;
  layerNum: number;
  penColor: number;
  penType: number;
  srcMaxX: number; // el.maxX — source EMR space bounds
  srcMaxY: number; // el.maxY — source EMR space bounds
  points: Array<{x: number; y: number}>;
  pressures: number[];
}

// Page dimensions (px) as returned by PluginFileAPI.getPageSize.
export interface PageSize {
  width: number;
  height: number;
}

// Discriminated union returned by tags.parseTag.
export type ParsedTag =
  | {kind: 'def';     id: string}
  | {kind: 'defm';    id: string}
  | {kind: 'defmark'; id: string}
  | {kind: 'defline'; id: string}
  | {kind: 'ref';     id: string; refId: string}
  | {kind: 'reflink'; id: string; refId: string}
  | {kind: 'table';   table: SymbolTable}
  | {kind: 'hl';      page: number}
  | {kind: 'warn';    id: string; refId: string}
  | {kind: 'report'}
  | {kind: 'unknown'};
