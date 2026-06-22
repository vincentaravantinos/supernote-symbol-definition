import {PluginFileAPI, PluginCommAPI} from 'sn-plugin-lib';
import {LOG, TAG_TABLE, SCHEMA_V, ELEMENT_TYPES} from '../constants';
import {SymbolTable, SymbolRecord, RefLocation} from '../model/types';
import {parseTag, buildTableTag} from '../utils/tags';

const TABLE_PAGE = 0; // symbol table lives on page 0 (first page)

// Note: PluginFileAPI.getElements has reversed argument order vs. all other
// file APIs: getElements(page, notePath) — see SDK_DOC.
function getElements(filePath: string, page: number) {
  return PluginFileAPI.getElements(page, filePath) as Promise<any>;
}

// ---- low-level read/write ---------------------------------------------------

// Find the symbol-table element num on page 0. Returns null if not found.
async function findTableNum(filePath: string): Promise<number | null> {
  const res: any = await getElements(filePath, TABLE_PAGE);
  if (!res?.success) return null;
  const elements: any[] = res.result ?? [];
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (tag.kind === 'table') return el.numInPage as number;
  }
  return null;
}

// Read the SymbolTable from the note. Returns null if the table element doesn't
// exist yet (first Define on a fresh note).
export async function readTable(filePath: string): Promise<SymbolTable | null> {
  const res: any = await getElements(filePath, TABLE_PAGE);
  if (!res?.success) {
    console.error(`${LOG} readTable: getElements failed`, res);
    return null;
  }
  const elements: any[] = res.result ?? [];
  console.log(`${LOG} readTable: ${elements.length} elements on page 0, types=${JSON.stringify(elements.map((e: any) => e?.type))}`);
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    console.log(`${LOG} readTable: el type=${el?.type} userData=${String(el?.userData).slice(0, 60)} tag.kind=${tag.kind}`);
    if (tag.kind === 'table') return tag.table;
  }
  return null;
}

// Persist an updated SymbolTable. If a table stroke already exists on page 0
// it is replaced via delete+insert; otherwise a new carrier stroke is inserted.
// We use a STROKE element (not TEXT) because getElements is known to return strokes.
// The carrier is a single-point white stroke at EMR origin — effectively invisible.
export async function writeTable(filePath: string, table: SymbolTable): Promise<void> {
  const userData = buildTableTag(table);
  const existing = await findTableNum(filePath);

  // Delete the old carrier before inserting the updated one.
  if (existing !== null) {
    await PluginFileAPI.deleteElements(filePath, TABLE_PAGE, [existing]);
  }

  // Build a single-point white stroke at (0, 0) as the carrier.
  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.STROKE);
  if (!cr?.success || !cr.result) {
    console.error(`${LOG} writeTable: createElement(STROKE) failed`);
    return;
  }
  const el: any = cr.result;
  el.pageNum = TABLE_PAGE;
  el.userData = userData;
  // Invisible: white pen, minimal size, single point at origin.
  el.stroke.thickness  = 1;
  el.stroke.layerNum   = 0;
  el.stroke.penColor   = 0xFE; // white
  el.stroke.penType    = 10;   // fineliner
  el.stroke.maxX       = 1;
  el.stroke.maxY       = 1;
  await el.stroke.points.setRange(0, 1, [{x: 0, y: 0}]);
  await el.stroke.pressures.setRange(0, 1, [0]);

  const insRes: any = await PluginFileAPI.insertElements(filePath, TABLE_PAGE, [el]);
  console.log(`${LOG} writeTable: insertElements success=${insRes?.success} err=${insRes?.error}`);
}

// ---- higher-level helpers ---------------------------------------------------

// Return the current table, or an empty one if it doesn't exist yet.
export async function getOrCreateTable(filePath: string): Promise<SymbolTable> {
  return (await readTable(filePath)) ?? {v: SCHEMA_V, symbols: []};
}

// Add or replace a symbol record in the table and persist.
export async function upsertSymbol(filePath: string, record: SymbolRecord): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const idx = table.symbols.findIndex(s => s.id === record.id);
  if (idx >= 0) table.symbols[idx] = record;
  else table.symbols.push(record);
  await writeTable(filePath, table);
}

// Add a reference location to an existing symbol.
export async function addRef(
  filePath: string,
  symbolId: string,
  ref: RefLocation,
): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) {
    console.error(`${LOG} addRef: symbol ${symbolId} not found in table`);
    return;
  }
  sym.refs.push(ref);
  await writeTable(filePath, table);
}

// Remove a reference instance (by refId) from a symbol.
export async function removeRef(
  filePath: string,
  symbolId: string,
  refId: string,
): Promise<void> {
  const table = await getOrCreateTable(filePath);
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return;
  sym.refs = sym.refs.filter(r => r.refId !== refId);
  await writeTable(filePath, table);
}

// ---- self-heal --------------------------------------------------------------

// Check every symbol in the table against the real file. For each symbol:
// - if its definition strokes are gone → warn, remove symbol (refs become inert)
// - if dangling refs exist → remove them silently (strokes already gone)
// Rewrites the table only if changes were made. Returns the healed table.
export async function healTable(filePath: string): Promise<SymbolTable> {
  const table = await getOrCreateTable(filePath);
  let changed = false;
  const survivingSymbols: SymbolRecord[] = [];

  for (const sym of table.symbols) {
    const defFound = await hasTaggedStroke(filePath, sym.defPage, `SD_DEF:${sym.id}`);
    if (!defFound) {
      const refCount = sym.refs.length;
      console.warn(
        `${LOG} healTable: symbol ${sym.id} definition deleted; ` +
        `${refCount} reference(s) will become inert ink`,
      );
      alert(`A symbol's definition was deleted. ${refCount} reference(s) remain as inert ink.`);
      changed = true;
      continue; // drop symbol from table
    }

    // Check each ref; drop those whose strokes are gone.
    const validRefs: RefLocation[] = [];
    for (const ref of sym.refs) {
      const refFound = await hasTaggedStroke(filePath, ref.page, `SD_REF:${sym.id}:${ref.refId}`);
      if (refFound) validRefs.push(ref);
      else changed = true;
    }
    survivingSymbols.push({...sym, refs: validRefs});
  }

  if (changed) {
    const healed: SymbolTable = {v: SCHEMA_V, symbols: survivingSymbols};
    await writeTable(filePath, healed);
    return healed;
  }
  return table;
}

// Returns true if any element on the page has userData starting with prefix.
async function hasTaggedStroke(filePath: string, page: number, prefix: string): Promise<boolean> {
  const res: any = await getElements(filePath, page);
  if (!res?.success) return false;
  const elements: any[] = res.result ?? [];
  return elements.some(el => typeof el?.userData === 'string' && el.userData.startsWith(prefix));
}
