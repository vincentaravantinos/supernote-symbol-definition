import {PluginCommAPI, PluginFileAPI, PluginNoteAPI, PluginManager} from 'sn-plugin-lib';
import {
  BTN_DEFINE_ID, BTN_DEFINE_NAME,
  BTN_GOTO_ID,   BTN_GOTO_NAME,
  BTN_RENAME_ID, BTN_RENAME_NAME,
  BUILD_TAG, LOG,
  ELEMENT_TYPES,
} from './constants';
import {acquireBusy, releaseBusy} from './logic/busy';

const BUTTON_NAMES: Record<number, string> = {
  [BTN_DEFINE_ID]: BTN_DEFINE_NAME,
  [BTN_GOTO_ID]:   BTN_GOTO_NAME,
  [BTN_RENAME_ID]: BTN_RENAME_NAME,
};

async function drainAccessor<T>(accessor: any): Promise<T[]> {
  if (!accessor || typeof accessor.size !== 'function') return [];
  const n: number = await accessor.size();
  if (!n || n <= 0) return [];
  return await accessor.getRange(0, n);
}

// ---------------------------------------------------------------------------
// SPIKE 0.8 state: set by the "Rename Symbol" button, consumed by the motion
// listener on ACTION_DOWN when the user arrives on the definition page.
// ---------------------------------------------------------------------------
type PendingHighlight = {filePath: string; defPage: number};
let pendingHighlight: PendingHighlight | null = null;

// Called from the motion listener on ACTION_DOWN.
// toolType 2 = pen (spike 0.8 path); toolType 1 = finger (spike 0.9 path).
export async function onMotionDown(toolType: number): Promise<void> {
  if (toolType === 1 && spike09State) {
    const s = spike09State;
    spike09State = null;
    await spike_promiseAllHighlight(s.filePath, s.defPage);
    return;
  }
  if (toolType === 2) await onPenDown_spike08();
}

async function onPenDown_spike08() {
  if (!pendingHighlight) return;
  if (!acquireBusy()) return; // a real operation is running; skip silently
  const ph = pendingHighlight;
  try {
    const pageRes: any = await PluginCommAPI.getCurrentPageNum();
    const currentPage  = pageRes?.result as number;
    if (currentPage !== ph.defPage) {
      console.log(
        `${LOG} SPIKE 0.8: pen-down on page=${currentPage}, waiting for page=${ph.defPage}`,
      );
      return; // not there yet — keep pendingHighlight set
    }

    pendingHighlight = null; // consume; don't insert twice
    console.log(`${LOG} SPIKE 0.8: arrived on defPage=${ph.defPage} — inserting highlight`);

    // A rectangle outline centred on the upper portion of the page.
    // In the real implementation the bbox comes from the definition element positions.
    const L = 200, T = 200, R = 700, B = 450;
    const createRes: any = await PluginCommAPI.createElement(ELEMENT_TYPES.GEO);
    if (!createRes?.success || !createRes.result) {
      console.error(`${LOG} SPIKE 0.8: createElement(GEO) failed`);
      return;
    }
    const geoEl: any = createRes.result;
    geoEl.geometry = {
      type: 'GEO_polygon',
      points: [{x:L,y:T},{x:R,y:T},{x:R,y:B},{x:L,y:B},{x:L,y:T}],
      penColor: 0xC9, // light grey
      penType:  10,   // fineliner
      penWidth: 300,
    };
    geoEl.pageNum = ph.defPage;

    await PluginNoteAPI.saveCurrentNote();
    const insertRes: any = await PluginFileAPI.insertElements(ph.filePath, ph.defPage, [geoEl]);
    await PluginCommAPI.reloadFile();
    console.log(
      `${LOG} SPIKE 0.8: highlight inserted on current page — ` +
      `insert=${JSON.stringify(insertRes?.success)} — should be visible now`,
    );
  } catch (e) {
    console.error(`${LOG} SPIKE 0.8 onPenDown error`, e);
  } finally {
    releaseBusy();
  }
}

// ---------------------------------------------------------------------------
// Spikes 0.5 + 0.6: recognize + re-insert 2× thicker (Define Symbol)
// ---------------------------------------------------------------------------
async function spike_defineSymbol(filePath: string, page: number, elements: any[]) {
  const strokes = elements.filter(e => e?.type === ELEMENT_TYPES.STROKE);
  if (strokes.length === 0) {
    alert('No strokes in selection.'); return;
  }

  const sizeRes: any = await PluginFileAPI.getPageSize(filePath, page);
  const pageSize = sizeRes?.success && sizeRes.result
    ? {width: sizeRes.result.width, height: sizeRes.result.height}
    : {width: 1404, height: 1872};

  const tRecog = Date.now();
  const recogRes: any = await PluginCommAPI.recognizeElements(strokes, pageSize);
  console.log(
    `${LOG} SPIKE 0.5: latency=${Date.now()-tRecog}ms ` +
    `success=${recogRes?.success} result=${JSON.stringify(recogRes?.result)}`,
  );

  type RawStroke = {el: any; points: any[]; pressures: any[]};
  const serialized: RawStroke[] = [];
  for (const el of strokes) {
    serialized.push({
      el,
      points:    await drainAccessor<any>(el.stroke?.points),
      pressures: await drainAccessor<number>(el.stroke?.pressures),
    });
  }

  await PluginNoteAPI.saveCurrentNote();
  await PluginCommAPI.setLassoBoxState(2);

  const newEls: any[] = [];
  for (const {el, points, pressures} of serialized) {
    const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.STROKE);
    if (!cr?.success || !cr.result) continue;
    const newEl: any = cr.result;
    newEl.thickness = (el.thickness ?? 1) * 2;
    newEl.pageNum   = page;
    newEl.layerNum  = el.layerNum ?? 0;
    if (!newEl.stroke) newEl.stroke = {};
    newEl.stroke.penColor = el.stroke?.penColor ?? 0;
    newEl.stroke.penType  = el.stroke?.penType  ?? 10;
    // NOTE: points need EMR rescaling (el.maxX→pageMaxX) for correct position;
    // omitted here since this is spike-only code — the Phase 1 serializer handles it.
    if (points.length    > 0) await newEl.stroke.points.setRange(0, points.length, points);
    if (pressures.length > 0) await newEl.stroke.pressures.setRange(0, pressures.length, pressures);
    newEls.push(newEl);
  }

  if (newEls.length === 0) { alert('Failed to build elements.'); return; }
  const ins: any = await PluginFileAPI.insertElements(filePath, page, newEls);
  if (ins?.success) {
    const nums = strokes.map((e:any) => e.numInPage).filter((n:any) => typeof n === 'number');
    if (nums.length > 0) await PluginFileAPI.deleteElements(filePath, page, nums);
  }
  await PluginCommAPI.reloadFile();
}

// ---------------------------------------------------------------------------
// Spike 0.4: insert a stroke link (Go to Definition)
// ---------------------------------------------------------------------------
async function spike_gotoDefinition(filePath: string, page: number, elements: any[]) {
  const strokes = elements.filter((e:any) => e?.type === ELEMENT_TYPES.STROKE);
  if (strokes.length === 0) { alert('No strokes in selection.'); return; }
  const nums = strokes.map((e:any) => e.numInPage).filter((n:any) => typeof n === 'number');
  const lr: any = (await PluginCommAPI.getLassoRect())?.result ?? {left:0,top:0,right:100,bottom:100};

  await PluginNoteAPI.saveCurrentNote();
  await PluginCommAPI.setLassoBoxState(2);

  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.LINK);
  if (!cr?.success || !cr.result) { alert('createElement(LINK) failed.'); return; }
  const linkEl: any = cr.result;
  linkEl.link = {
    category: 1, X: Math.round(lr.left), Y: Math.round(lr.top),
    width: Math.max(1, Math.round(lr.right-lr.left)),
    height: Math.max(1, Math.round(lr.bottom-lr.top)),
    page, style: 0, linkType: 0, destPath: filePath, destPage: 1,
    fontSize: 0, fullText: '', showText: '', italic: 0,
    controlTrailNums: nums,
  };
  linkEl.pageNum = page;
  await PluginFileAPI.insertElements(filePath, page, [linkEl]);
  await PluginCommAPI.reloadFile();
  console.log(`${LOG} SPIKE 0.4: stroke link inserted`);
}

// ---------------------------------------------------------------------------
// SPIKE 0.9: Promise.all highlight flow.
// "Rename Symbol" arms the spike; the next finger ACTION_DOWN fires it.
// Validates: (a) tight-poll keeps runtime alive without setTimeout once
// insertSDHL bridge calls finish; (b) reloadFile() on the arrived page makes
// the GEO visible with no user touch.
// ---------------------------------------------------------------------------
type Spike09State = {filePath: string; defPage: number};
let spike09State: Spike09State | null = null;

async function pollForPage(targetPage: number): Promise<void> {
  let attempts = 0;
  while (true) {
    const res: any = await PluginCommAPI.getCurrentPageNum();
    attempts++;
    if ((res?.result as number) === targetPage) {
      console.log(`${LOG} SPIKE 0.9: arrived page=${targetPage} after ${attempts} polls`);
      return;
    }
  }
}

async function insertSDHL(filePath: string, defPage: number): Promise<void> {
  const L = 200, T = 200, R = 700, B = 450;
  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.GEO);
  if (!cr?.success || !cr.result) { console.error(`${LOG} SPIKE 0.9: createElement(GEO) failed`); return; }
  const geoEl: any = cr.result;
  geoEl.geometry = {
    type: 'GEO_polygon',
    points: [{x:L,y:T},{x:R,y:T},{x:R,y:B},{x:L,y:B},{x:L,y:T}],
    penColor: 0xC9, penType: 10, penWidth: 300,
  };
  geoEl.pageNum = defPage;
  await PluginNoteAPI.saveCurrentNote();
  const ins: any = await PluginFileAPI.insertElements(filePath, defPage, [geoEl]);
  console.log(`${LOG} SPIKE 0.9: insertSDHL done success=${ins?.success}`);
}

async function spike_promiseAllHighlight(filePath: string, defPage: number): Promise<void> {
  if (!acquireBusy()) { console.log(`${LOG} SPIKE 0.9: busy — skipped`); return; }
  try {
    console.log(`${LOG} SPIKE 0.9: Promise.all start defPage=${defPage}`);
    await Promise.all([
      insertSDHL(filePath, defPage),
      pollForPage(defPage),
    ]);
    console.log(`${LOG} SPIKE 0.9: Promise.all settled — reloadFile on page=${defPage}`);
    await PluginCommAPI.reloadFile();
    console.log(`${LOG} SPIKE 0.9: done — GEO should be visible without any touch`);
  } catch (e) {
    console.error(`${LOG} SPIKE 0.9 error`, e);
  } finally {
    releaseBusy();
  }
}

async function spike_armSpike09(filePath: string, page: number, _elements: any[]) {
  await PluginCommAPI.setLassoBoxState(2);
  spike09State = {filePath, defPage: 0};
  console.log(`${LOG} SPIKE 0.9: armed on page=${page} — finger-tap a link to page 1`);
  alert('SPIKE 0.9: armed. Finger-tap the link to page 1 — GEO should appear automatically on arrival.');
}

// ---------------------------------------------------------------------------
// Main lasso-button dispatcher
// ---------------------------------------------------------------------------
export async function handleLassoButton(buttonId: number) {
  if (!acquireBusy()) { alert('Busy — please wait.'); return; }
  const watchdog = setTimeout(() => releaseBusy(), 60000);
  let viewShown = false;
  try {
    const filePathRes: any = await PluginCommAPI.getCurrentFilePath();
    const pageRes: any     = await PluginCommAPI.getCurrentPageNum();
    if (!filePathRes?.success || typeof filePathRes.result !== 'string') { alert('Cannot get file path.'); return; }
    if (!pageRes?.success    || typeof pageRes.result    !== 'number')   { alert('Cannot get page.'); return; }
    const filePath = filePathRes.result as string;
    const page     = pageRes.result     as number;

    const elementsRes: any = await PluginCommAPI.getLassoElements();
    const elements: any[]  = elementsRes?.success ? (elementsRes.result ?? []) : [];
    if (elements.length === 0) { alert('Please make a selection first.'); return; }

    try { await PluginManager.showPluginView(); viewShown = true; } catch {}

    console.log(
      `${LOG} ${BUTTON_NAMES[buttonId] ?? buttonId} fired ` +
      `page=${page} elements=${elements.length} build=${BUILD_TAG}`,
    );
    try {
      if      (buttonId === BTN_DEFINE_ID)  await spike_defineSymbol(filePath, page, elements);
      else if (buttonId === BTN_GOTO_ID)    await spike_gotoDefinition(filePath, page, elements);
      else if (buttonId === BTN_RENAME_ID)  await spike_armSpike09(filePath, page, elements);
    } finally {
      for (const el of elements) { try { el.recycle?.(); } catch {} }
    }
  } catch (e) {
    console.error(`${LOG} handleLassoButton error`, e);
    alert('An error occurred.');
  } finally {
    clearTimeout(watchdog);
    releaseBusy();
    if (viewShown) { try { await PluginManager.closePluginView(); } catch {} }
  }
}

// ---------------------------------------------------------------------------
// Sidebar button (0.2 + 0.3 confirmed; now just shows plugin view)
// ---------------------------------------------------------------------------
export async function handleSidebarButton() {
  if (!acquireBusy()) { alert('Busy — please wait.'); return; }
  const watchdog = setTimeout(() => releaseBusy(), 60000);
  try {
    console.log(`${LOG} sidebar "Use Symbol" fired build=${BUILD_TAG}`);
    await PluginManager.showPluginView();
  } catch (e) {
    console.error(`${LOG} handleSidebarButton error`, e);
  } finally {
    clearTimeout(watchdog);
    releaseBusy();
  }
}
