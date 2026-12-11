// CR-048: software-in-the-loop world model of the tablet, standing in for
// the real sn-plugin-lib (mapped in jest.config.js).
//
// Three fidelity levels — keep it that way:
// - MODELLED: the note as data (pages, elements, numInPage, userData,
//   stroke points + their scale, links). Behaves like the real store as far
//   as our code depends on it.
// - SCRIPTED: host interactions whose outcome a test decides (permission
//   answers, lasso selection, view show/close, page rendering).
// - NOT MODELLED: timing, native view lifecycle, rendering, real ink. Never
//   argue a manual test away for those (roles.md, Architect).
//
// Each modelled behaviour notes its source. Model only what a test needs.

type Accessor<T> = {
  size(): Promise<number>;
  getRange(start: number, end: number): Promise<T[]>;
  setRange(start: number, end: number, values: T[]): Promise<void>;
  _data: T[];
};

function accessor<T>(data: T[] = []): Accessor<T> {
  const a: Accessor<T> = {
    _data: data,
    async size() { return a._data.length; },
    async getRange(start, end) { return a._data.slice(start, end).map(v => (typeof v === 'object' ? {...(v as any)} : v)); },
    async setRange(start, _end, values) { a._data.splice(start, values.length, ...values); },
  };
  return a;
}

// Page 1404x1872 px ↔ EMR 15819x11864 (A5X; observed in B-077 logs).
const DEFAULT_PAGE = {width: 1404, height: 1872};
// Half a pen stroke's width, px: how far ink pokes past its points (B-090).
const INK_HALF_WIDTH_PX = 3;
export const PAGE_EMR = {maxX: 15819, maxY: 11864};

interface Note { pages: any[][] }

function clone(el: any): any {
  const c = {...el};
  if (el.stroke) {
    c.stroke = {...el.stroke, points: accessor([...el.stroke.points._data]), pressures: accessor([...el.stroke.pressures._data])};
  }
  if (el.link) c.link = {...el.link, controlTrailNums: el.link.controlTrailNums ? [...el.link.controlTrailNums] : el.link.controlTrailNums};
  if (el.textBox) c.textBox = {...el.textBox, textRect: el.textBox.textRect ? {...el.textBox.textRect} : undefined};
  return c;
}

const ok = (result: any = true) => ({success: true, result});
const fail = (message: string) => ({success: false, error: {code: -1, message}});

export const world = {
  notes: new Map<string, Note>(),
  currentFile: '/note/test.note',
  currentPage: 0,
  // SCRIPTED
  permissions: new Map<string, number>(), // name -> hasPermission value (1 = granted)
  requestAnswer: 1 as number,             // what requestPermission resolves to (0 = not granted)
  lasso: [] as any[],                     // what getLassoElements returns
  // canHandwrite(): false while one of the tablet's own panels/menus is
  // open (B-091 logcat); 'fail' = the call itself fails.
  canHandwrite: true as boolean | 'fail',
  // FAULTS (documented SDK quirks, SDK_DOC.md)
  failNextReads: 0,                       // getElements returns success:false
  emptyNextReads: 0,                      // getElements returns success with [] (read mid-reload, B-084)
  // …but only as it happens on the tablet: a read of the current page right
  // after a write to it (B-084: "only the current page, only right after a write").
  writtenSinceRead: new Set<number>(),
  dropNextWrites: 0,                      // insert/modify reports success, lands nothing
  dropNextDeletes: 0,                     // delete reports success, lands nothing (B-079 page 1)
  hangNextReloads: 0,                     // reloadFile never resolves (B-086)
  // jumpToPage lands only after this many getCurrentPageNum reads (CR-059:
  // a programmatic jump takes longer than a link tap).
  jumpLatencyReads: 0,
  pendingJump: null as null | {page: number; reads: number},
  // MODELLED (B-092 logcat): a finger tap on a link makes the host itself
  // jump to the link's page ~240 ms after the lift. Lands once Date.now()
  // reaches `at` (checked on getCurrentPageNum).
  hostJump: null as null | {page: number; at: number},
  // Pages deleted from since the last saveCurrentNote: an insert there lands
  // nothing, though it reports success (B-079, FEEDBACK.md: saving between
  // the delete and the insert fixes it).
  unflushedDeletes: new Set<number>(),
  // Call log: every SDK call, for order/absence assertions.
  calls: [] as string[],
  // Files on the tablet's disk (preview PNGs): what an Image can load.
  files: new Set<string>(),
  // What each generateLassoPreview drew: image path -> numInPage of the
  // elements selected at that moment (B-090: the image is the selection).
  previewSelections: new Map<string, number[]>(),

  reset(): void {
    this.notes.clear();
    this.currentFile = '/note/test.note';
    this.currentPage = 0;
    this.permissions = new Map([
      ['plugin.permission.FILE:READ', 1],
      ['plugin.permission.FILE:WRITE', 1],
      ['plugin.permission.FILE:DELETE', 1],
    ]);
    this.requestAnswer = 1;
    this.lasso = [];
    this.canHandwrite = true;
    this.failNextReads = 0;
    this.emptyNextReads = 0;
    this.writtenSinceRead = new Set<number>();
    this.dropNextWrites = 0;
    this.dropNextDeletes = 0;
    this.hangNextReloads = 0;
    this.jumpLatencyReads = 0;
    this.pendingJump = null;
    this.hostJump = null;
    this.unflushedDeletes = new Set<number>();
    this.calls = [];
    this.files = new Set<string>();
    this.previewSelections = new Map<string, number[]>();
  },

  note(path?: string, pages = 3): Note {
    const key = path ?? world.currentFile;
    let n = world.notes.get(key);
    if (!n) { n = {pages: Array.from({length: pages}, () => [])}; world.notes.set(key, n); }
    return n;
  },

  // Test helper: put a stroke on a page directly (as if handwritten).
  // `scale` lets a test give it a foreign EMR scale (B-077).
  addStroke(page: number, points: Array<{x: number; y: number}>, userData = '', scale = PAGE_EMR): any {
    const el = {
      type: 0, userData, maxX: scale.maxX, maxY: scale.maxY, thickness: 2, layerNum: 0,
      stroke: {penColor: 0, penType: 10, points: accessor(points), pressures: accessor(points.map(() => 1000))},
    };
    return insert(this.currentFile, page, [el])[0];
  },
};
world.reset();

function log(name: string): void { world.calls.push(name); }

export function insert(path: string, page: number, els: any[]): any[] {
  const p = world.note(path).pages[page];
  // numInPage: next free number on the page, never reused or renumbered
  // (assumption: B-077 logs showed links' controlTrailNums still matching
  // after erasing on the page).
  const out = els.map(el => {
    const next = p.reduce((m, e) => Math.max(m, e.numInPage), 0) + 1;
    const stored = clone({...el, numInPage: next, pageNum: page});
    p.push(stored);
    return clone(stored);
  });
  return out;
}

export const PluginFileAPI = {
  async getElements(page: number, path: string) {
    log(`getElements:${page}`);
    if (world.failNextReads > 0) { world.failNextReads--; return fail('read failed (injected)'); }
    // The reload lasts while there are empty reads left to give.
    const midReload = page === world.currentPage && world.writtenSinceRead.has(page);
    if (midReload && world.emptyNextReads > 0) { world.emptyNextReads--; return ok([]); }
    world.writtenSinceRead.delete(page);
    const n = world.notes.get(path);
    if (!n || !n.pages[page]) return fail('no such page');
    return ok(n.pages[page].map(clone));
  },
  async insertElements(path: string, page: number, els: any[]) {
    log(`insertElements:${page}`);
    if (world.dropNextWrites > 0) { world.dropNextWrites--; return ok(); }
    // A stroke belongs to at most one link: a link over strokes another link
    // on the page already covers is refused, nothing inserted (B-079 logcat:
    // code 513 "already occupied by another link or title").
    // After a delete on this page, a link isn't accepted until the note is
    // saved (B-085 logcat: 502 "Invalid element index for the link.
    // Corresponding element not found").
    // A link over strokes lying entirely off the page is refused (B-085:
    // a reference 270–440 px past the right edge, 502 on every attempt).
    const offPage = (n: number) => {
      const st = world.note(path).pages[page].find((e: any) => e.numInPage === n);
      const pts = st?.stroke?.points?._data ?? [];
      return pts.length > 0 && pts.every((q: any) => q.x < 0 || q.y < 0 || q.x > PAGE_EMR.maxX || q.y > PAGE_EMR.maxY);
    };
    if (els.some(el => { const c = el.link?.controlTrailNums ?? []; return c.length > 0 && c.every(offPage); })) {
      return {success: false, error: {code: 502, message: 'Invalid element index for the link. Corresponding element not found. Cannot call the API!'}};
    }
    if (world.unflushedDeletes.has(page)) return ok();
    const taken = new Set(world.note(path).pages[page].flatMap((e: any) => e.link?.controlTrailNums ?? []));
    if (els.some(el => (el.link?.controlTrailNums ?? []).some((n: number) => taken.has(n)))) {
      return {success: false, error: {code: 513, message: 'The strokes referenced by this link are already occupied by another link or title, so related APIs cannot be called.'}};
    }
    insert(path, page, els);
    world.writtenSinceRead.add(page);
    return ok();
  },
  async deleteElements(path: string, page: number, nums: number[]) {
    log(`deleteElements:${page}`);
    if (world.dropNextDeletes > 0) { world.dropNextDeletes--; return ok(); }
    const p = world.note(path).pages[page];
    world.note(path).pages[page] = p.filter(e => !nums.includes(e.numInPage));
    world.unflushedDeletes.add(page);
    world.writtenSinceRead.add(page);
    return ok();
  },
  async modifyElements(path: string, page: number, els: any[]) {
    log(`modifyElements:${page}`);
    if (world.dropNextWrites > 0) { world.dropNextWrites--; return ok(); }
    const p = world.note(path).pages[page];
    for (const el of els) {
      const i = p.findIndex(e => e.numInPage === el.numInPage);
      if (i >= 0) p[i] = clone({...el, pageNum: page});
    }
    return ok();
  },
  async getPageSize(_path: string, _page: number) { log('getPageSize'); return ok({...DEFAULT_PAGE}); },
  async getNoteTotalPageNum(path: string) { log('getNoteTotalPageNum'); return ok(world.note(path).pages.length); },
  // SCRIPTED: rendering isn't modelled — reports success, writes nothing.
  async generateNotePng(_p: any) { log('generateNotePng'); return ok(true); },
};

export const PluginCommAPI = {
  async createElement(type: number) {
    log('createElement');
    const el: any = {type, userData: '', maxX: PAGE_EMR.maxX, maxY: PAGE_EMR.maxY, thickness: 2, layerNum: 0};
    if (type === 0) el.stroke = {penColor: 0, penType: 10, points: accessor(), pressures: accessor()};
    if (type === 600) el.link = {controlTrailNums: []};
    if (type === 500) el.textBox = {};
    return ok(el);
  },
  async getCurrentFilePath() { log('getCurrentFilePath'); return ok(world.currentFile); },
  async getCurrentPageNum() {
    log('getCurrentPageNum');
    if (world.pendingJump && --world.pendingJump.reads <= 0) { world.currentPage = world.pendingJump.page; world.pendingJump = null; }
    if (world.hostJump && Date.now() >= world.hostJump.at) { world.currentPage = world.hostJump.page; world.hostJump = null; }
    return ok(world.currentPage);
  },
  async jumpToPage(page: number) {
    log(`jumpToPage:${page}`);
    if (world.jumpLatencyReads > 0) world.pendingJump = {page, reads: world.jumpLatencyReads};
    else world.currentPage = page;
    return ok(true);
  },
  // B-086: reloadFile can hang forever (never resolves).
  async reloadFile() { log('reloadFile'); if (world.hangNextReloads > 0) { world.hangNextReloads--; return new Promise(() => {}); } return ok(); },
  async canHandwrite() {
    log('canHandwrite');
    return world.canHandwrite === 'fail' ? fail('canHandwrite failed (injected)') : ok(world.canHandwrite);
  },
  async getLassoElements() { log('getLassoElements'); return ok(world.lasso.map(clone)); },
  // MODELLED (B-090 logcat, runs 1–8): selects on the current page the
  // strokes lying fully inside the rect *including their ink width* (a
  // rect drawn on the points alone drops border strokes), any text box
  // the rect merely touches (the ≝ was picked up by a 2 px overlap), and
  // geometry whose points lie inside. Nothing selected → result false and
  // the lasso already active stays active.
  async lassoElements(rect: {left: number; top: number; right: number; bottom: number}) {
    log('lassoElements');
    const W = DEFAULT_PAGE.width - 1, H = DEFAULT_PAGE.height - 1;
    const px = (q: {x: number; y: number}) => ({x: W - q.y * W / PAGE_EMR.maxY, y: q.x * H / PAGE_EMR.maxX});
    const inside = (x: number, y: number, m: number) =>
      x - m >= rect.left && x + m <= rect.right && y - m >= rect.top && y + m <= rect.bottom;
    const sel = world.note().pages[world.currentPage].filter((e: any) => {
      if (e.type === 0) return e.stroke.points._data.every((q: any) => { const p = px(q); return inside(p.x, p.y, INK_HALF_WIDTH_PX); });
      if (e.type === 500) {
        const r = e.textBox?.textRect;
        return !!r && r.left <= rect.right && r.right >= rect.left && r.top <= rect.bottom && r.bottom >= rect.top;
      }
      if (e.type === 700) return (e.geometry?.points ?? []).every((q: any) => inside(q.x, q.y, 1));
      return false;
    });
    if (sel.length === 0) return ok(false);
    world.lasso = sel.map(clone);
    return ok(true);
  },
  async setLassoBoxState(_s: number) { log('setLassoBoxState'); return ok(); },
  async generateLassoPreview(imagePath: string) {
    log('generateLassoPreview');
    world.files.add(imagePath);
    world.previewSelections.set(imagePath, world.lasso.map((e: any) => e.numInPage));
    return ok({imagePath});
  },
};

export const PluginManager = {
  async showPluginView() { log('showPluginView'); return true; },
  async closePluginView() { log('closePluginView'); return true; },
  async getPluginDirPath() { return '/plugin'; },
  async hasPermission(name: string) { log(`hasPermission:${name}`); return world.permissions.get(name) ?? 0; },
  async requestPermission(name: string, _desc?: string) {
    log(`requestPermission:${name}`);
    if (world.requestAnswer === 1 || world.requestAnswer === 2) world.permissions.set(name, 1);
    return world.requestAnswer;
  },
};

export const PluginNoteAPI = {
  async saveCurrentNote() { log('saveCurrentNote'); world.unflushedDeletes.clear(); return ok(); },
};

export const PointUtils = {
  getRealMaxX(size: {width: number; height: number}) { return size.height === 1872 ? PAGE_EMR.maxX : Math.round(size.height * 8.45); },
  getRealMaxY(size: {width: number; height: number}) { return size.width === 1404 ? PAGE_EMR.maxY : Math.round(size.width * 8.45); },
};
