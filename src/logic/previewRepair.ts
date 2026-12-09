import {Image} from 'react-native';
import {PluginCommAPI, PluginManager} from 'sn-plugin-lib';
import {LOG} from '../constants';
import {SymbolTable} from '../model/types';
import {
  serializeStroke, strokesBoundingBoxEMR, emrBboxToScreenRect, getPageSizeOrDefault, captureLassoPreview,
} from '../utils/elementSerializer';
import {resolveSymbolElementsOnPage} from './resolve';
import {getOrCreateTable, writeTable} from './symbolTable';
import {jumpToPageAndWait} from './highlightManager';
import {updateBusyText} from './pickerBridge';

// CR-060 / REQ-164: Repair terms gives every term its ink preview back.
// A term can lose its stored path (a table rebuilt from tags carries none,
// B-089) or its image file. Path lost, file there → point back at it,
// silently. File gone → capture again from the term's own ink, which
// means visiting its page (lassoElements works on the shown page only).

// The SDK has no file-exists call: ask the image loader instead.
function imageLoads(path: string): Promise<boolean> {
  return new Promise(resolve => {
    Image.getSize('file://' + path + '?t=' + Date.now(), () => resolve(true), () => resolve(false));
  });
}

export async function repairPreviews(filePath: string, table: SymbolTable): Promise<void> {
  const pluginDir = await PluginManager.getPluginDirPath();
  if (!pluginDir) return;

  const restored = new Map<string, string>();
  const toCapture: Array<{id: string; defPage: number}> = [];
  for (const sym of table.symbols) {
    // Same file name capturePreviewPng always writes.
    const candidate = sym.previewPath ?? `${pluginDir}/preview_${sym.id}.png`;
    if (await imageLoads(candidate)) {
      if (sym.previewPath !== candidate) restored.set(sym.id, candidate);
    } else {
      toCapture.push({id: sym.id, defPage: sym.defPage});
    }
  }

  let startPage: number | null = null;
  if (toCapture.length > 0) {
    const cur: any = await PluginCommAPI.getCurrentPageNum();
    startPage = cur?.success ? cur.result : null;
  }
  for (let i = 0; i < toCapture.length; i++) {
    const {id, defPage} = toCapture[i];
    updateBusyText(`Restoring preview ${i + 1} of ${toCapture.length}…`);
    // Always through the jump, even onto the page already shown: it also
    // closes our view, so the lasso runs on the bare page.
    if (!(await jumpToPageAndWait(defPage, 'repairPreviews'))) {
      console.warn(`${LOG} repairPreviews: could not reach page ${defPage} for ${id}, skipping`);
      continue;
    }
    const els = await resolveSymbolElementsOnPage(filePath, defPage, id, ['def', 'defm']);
    const strokes = (await Promise.all(els.map(te => serializeStroke(te.el))))
      .filter((s): s is NonNullable<typeof s> => s !== null);
    const pageSize = await getPageSizeOrDefault(filePath, defPage);
    const bbox = strokesBoundingBoxEMR(strokes, pageSize);
    if (!bbox) { console.warn(`${LOG} repairPreviews: no ink for ${id} on page ${defPage}, skipping`); continue; }
    const path = await captureLassoPreview(emrBboxToScreenRect(bbox, pageSize, 0), id, 'repairPreviews', true);
    if (path) restored.set(id, path);
  }
  if (toCapture.length > 0) {
    if (startPage !== null) await jumpToPageAndWait(startPage, 'repairPreviews');
    try { await PluginManager.showPluginView(); } catch {}
  }

  if (restored.size === 0) return;
  // Write onto the stored table, not the caller's copy, so nothing else
  // written since is lost.
  const stored = await getOrCreateTable(filePath);
  for (const sym of stored.symbols) {
    const p = restored.get(sym.id);
    if (p) sym.previewPath = p;
  }
  await writeTable(filePath, stored);
  console.log(`${LOG} repairPreviews: restored ${restored.size} preview(s), captured ${toCapture.length} candidate(s)`);
}
