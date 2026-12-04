import {PluginFileAPI, PluginManager, PointUtils} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {RefLocation, OrphanRefLocation} from '../model/types';
import {serializeStroke, strokesBoundingBoxEMR, emrBboxToScreenRect, getPageSizeOrDefault} from '../utils/elementSerializer';
import {resolveRefInstanceOnPage, resolveReflinkInstanceStrokes} from './resolve';
import {ensureHealthy, findOrphanedReferences} from './symbolTable';
import {checkOrphanedRefs} from './orphanWarning';
import {invalidateAllLoadedPages} from './refRectCache';
import {updateBusyText} from './pickerBridge';

// CR-001: the orphan and usages results shown in the plugin's own pop-up
// list ("Result lists" in SPEC.md).

export interface ScreenRect {left: number; top: number; right: number; bottom: number}

export interface ResultEntry {
  page: number;
  rect: ScreenRect;   // the reference's exact ink outline, screen px
  pngPath: string;    // rendering of `page`, 1404x1872 = screen px
}

export interface ResultGroup {
  symbolId: string;
  previewPath?: string; // term's own ink preview, if a file exists
  entries: ResultEntry[];
}

export interface ResultList {
  kind: 'orphans' | 'usages';
  groups: ResultGroup[]; // orphans: one per deleted term; usages: exactly one
  gatheredAt: number;
}

// Session-only cache (REQ-240), keyed by note path. Never persisted: a list
// that survives a restart could be days stale.
const _cache = new Map<string, {orphans?: ResultList; usages: Map<string, ResultList>}>();

function entryFor(filePath: string) {
  let e = _cache.get(filePath);
  if (!e) { e = {usages: new Map()}; _cache.set(filePath, e); }
  return e;
}

export function cachedOrphans(filePath: string): ResultList | undefined {
  return _cache.get(filePath)?.orphans;
}

export function cachedUsages(filePath: string, symbolId: string): ResultList | undefined {
  return _cache.get(filePath)?.usages.get(symbolId);
}

// The plugin itself resolved this term's orphans (e.g. Recover Orphan) —
// drop them from the cached list rather than make the user press Refresh.
export function forgetOrphanGroup(filePath: string, symbolId: string): void {
  const list = _cache.get(filePath)?.orphans;
  if (list) list.groups = list.groups.filter(g => g.symbolId !== symbolId);
}

// The plugin itself changed this term's references (insert, redefine) —
// the next Find Usages rescans instead of showing a stale list.
export function forgetUsages(filePath: string, symbolId: string): void {
  _cache.get(filePath)?.usages.delete(symbolId);
}

export async function gatherOrphans(filePath: string): Promise<ResultList | string> {
  const {groups, inconclusive} = await findOrphanedReferences(filePath);
  // B-038: the scan gave up early — a partial list would claim orphans are
  // gone that it simply never reached. Keep any previous list.
  if (inconclusive) return 'Could not scan the note reliably right now — please try again.';

  // REQ-061: every orphan found gets its ⚠ marker now, not on a later tap.
  const pages = Array.from(new Set(groups.flatMap(g => g.refs.map(r => r.page))));
  for (let i = 0; i < pages.length; i++) {
    await checkOrphanedRefs(filePath, pages[i], i + 1, pages.length);
  }

  const pluginDir = await PluginManager.getPluginDirPath();
  const renders = new PageRenders(filePath, 'o');
  const out: ResultGroup[] = [];
  for (const g of groups) {
    out.push({
      symbolId: g.symbolId,
      // Written when the term was defined; never deleted with the term.
      previewPath: pluginDir ? `${pluginDir}/preview_${g.symbolId}.png` : undefined,
      entries: await entriesFor(filePath, g.symbolId, g.refs, renders),
    });
  }
  const list: ResultList = {kind: 'orphans', groups: out, gatheredAt: Date.now()};
  entryFor(filePath).orphans = list;
  return list;
}

export async function gatherUsages(filePath: string, symbolId: string): Promise<ResultList | string> {
  // B-047: force the disambiguating scan — sym.refs would otherwise
  // undercount a cross-page copy-pasted duplicate.
  const {table, duplicateDefs} = await ensureHealthy(filePath, {forceFullScan: true});
  // B-054: that scan re-read every page — clear stale hit-rects note-wide.
  invalidateAllLoadedPages();
  // REQ-078: two physical definitions — refuse rather than guess.
  const dupPages = duplicateDefs.get(symbolId);
  if (dupPages) {
    return `This term has more than one physical copy (pages ${dupPages.map(p => p + 1).join(', ')}) — delete all but one before finding its usages.`;
  }
  const sym = table.symbols.find(s => s.id === symbolId);
  if (!sym) return 'Term not found — it may have been deleted.';

  const entries = await entriesFor(filePath, symbolId, sym.refs, new PageRenders(filePath, `u_${symbolId}`));
  const list: ResultList = {
    kind: 'usages',
    groups: [{symbolId, previewPath: sym.previewPath, entries}],
    gatheredAt: Date.now(),
  };
  entryFor(filePath).usages.set(symbolId, list);
  return list;
}

async function entriesFor(
  filePath: string,
  symbolId: string,
  refs: Array<RefLocation | OrphanRefLocation>,
  renders: PageRenders,
): Promise<ResultEntry[]> {
  const entries: ResultEntry[] = [];
  for (let i = 0; i < refs.length; i++) {
    updateBusyText(`Preparing result ${i + 1} of ${refs.length}…`);
    const ref = refs[i];
    const rect = await refScreenRect(filePath, symbolId, ref);
    if (!rect) {
      console.warn(`${LOG} resultLists: no ink for ref=${ref.refId} page=${ref.page}, skipping`);
      continue;
    }
    const pngPath = await renders.get(ref.page);
    if (!pngPath) continue;
    entries.push({page: ref.page, rect, pngPath});
  }
  return entries.sort((a, b) => a.page - b.page || a.rect.top - b.rect.top);
}

// Exact (unpadded — unlike refRectCache's touch targets) outline of one
// reference instance. B-042: a reflink number pins one physical copy among
// undisambiguated duplicates sharing a refId.
async function refScreenRect(
  filePath: string,
  symbolId: string,
  ref: RefLocation | OrphanRefLocation,
): Promise<ScreenRect | null> {
  const reflinkNum = (ref as OrphanRefLocation).reflinkNumInPage;
  const tagged = reflinkNum !== undefined
    ? await resolveReflinkInstanceStrokes(filePath, ref.page, reflinkNum)
    : await resolveRefInstanceOnPage(filePath, ref.page, symbolId, ref.refId);
  if (tagged.length === 0) return null;
  const pageSize = await getPageSizeOrDefault(filePath, ref.page);
  // B-077: the bbox is page-scale — a stroke's own maxX/maxY would scale it twice.
  const pageMaxX = PointUtils.getRealMaxX(pageSize);
  const pageMaxY = PointUtils.getRealMaxY(pageSize);
  const serialized = (await Promise.all(tagged.map(t => serializeStroke(t.el))))
    .filter((s): s is NonNullable<typeof s> => s !== null);
  const bbox = strokesBoundingBoxEMR(serialized, pageSize);
  return bbox ? emrBboxToScreenRect(bbox, pageSize, pageMaxX, pageMaxY, 0) : null;
}

// One rendering per page per list, shared by every entry on that page. Named
// per note and per list so one list's Refresh can't change the image under
// another list's (older) outlines.
class PageRenders {
  private done = new Map<number, string | null>();
  constructor(private filePath: string, private listKey: string) {}

  async get(page: number): Promise<string | null> {
    if (this.done.has(page)) return this.done.get(page)!;
    const pluginDir = await PluginManager.getPluginDirPath();
    let path: string | null = null;
    if (pluginDir) {
      const candidate = `${pluginDir}/result_${hash(this.filePath)}_${this.listKey}_${page}.png`;
      const res: any = await PluginFileAPI.generateNotePng({notePath: this.filePath, page, times: 1, pngPath: candidate, type: 0});
      if (res?.success && res.result) path = candidate;
      else console.warn(`${LOG} resultLists: generateNotePng failed page=${page}`, res);
    }
    this.done.set(page, path);
    return path;
  }
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
