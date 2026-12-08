// CR-054: the single "Term Operations" lasso button — which operations a
// selection offers (SPEC "The Term Operations button", REQ-400–450).
import {ELEMENT_TYPES} from '../constants';
import {parseTag} from '../utils/tags';

export type TermOp = 'redefine' | 'assign' | 'detach' | 'usages';
export interface TermOpOption { op: TermOp; label: string }

export type Classification =
  | {kind: 'define'}                                  // REQ-400
  | {kind: 'references'}                              // REQ-450 (recover, or a live reference's message)
  | {kind: 'refusal'; message: string}                // REQ-118
  | {kind: 'term'; symbolId: string; ops: TermOpOption[]};

const isStroke = (el: any) => el?.type === ELEMENT_TYPES.STROKE;
const isOwn = (t: any, id: string) => (t.kind === 'def' || t.kind === 'defm') && t.id === id;

// A reference-only lasso (ref strokes, no term ink) — the recover path.
export function isGoToSelection(elements: any[]): boolean {
  let hasDef = false, hasRef = false;
  for (const el of elements) {
    if (!isStroke(el)) continue;
    const k = parseTag(el?.userData).kind;
    if (k === 'def' || k === 'defm') hasDef = true;
    else if (k === 'ref') hasRef = true;
  }
  return hasRef && !hasDef;
}

// REQ-040: ids whose own ink (def/defm), definition (defcontent) or ≝
// marker (TEXT tagged defmark) is in the lasso.
export function findDefSymbolIds(elements: any[]): string[] {
  const ids = new Set<string>();
  for (const el of elements) {
    const tag = parseTag(el?.userData);
    if (isStroke(el) && (tag.kind === 'def' || tag.kind === 'defm' || tag.kind === 'defcontent')) ids.add(tag.id);
    if (el?.type === ELEMENT_TYPES.TEXT && tag.kind === 'defmark') ids.add(tag.id);
  }
  return Array.from(ids);
}

// CR-004: ids referenced by the lasso's ref-tagged strokes.
export function findRefSymbolIds(elements: any[]): string[] {
  const ids = new Set<string>();
  for (const el of elements) {
    if (!isStroke(el)) continue;
    const tag = parseTag(el?.userData);
    if (tag.kind === 'ref') ids.add(tag.id);
  }
  return Array.from(ids);
}

// `pageElements`: the current page (the lassoed term is on it) — for the
// term's total own ink and whether it has a definition. `liveIds`: terms
// that still exist (REQ-142: ink of a gone term counts as plain ink).
export function classify(selection: any[], pageElements: any[], liveIds: Set<string>): Classification {
  if (isGoToSelection(selection)) return {kind: 'references'};
  const ids = findDefSymbolIds(selection).filter(id => liveIds.has(id));
  if (ids.length === 0) return {kind: 'define'};
  if (ids.length > 1) return {kind: 'refusal', message: 'Lasso one term at a time.'};
  const [id] = ids;

  let marker = false, ownSel = 0, defSel = 0, newInk = 0;
  for (const el of selection) {
    const t: any = parseTag(el?.userData);
    if (el?.type === ELEMENT_TYPES.TEXT && t.kind === 'defmark' && t.id === id) marker = true;
    if (!isStroke(el)) continue;
    if (isOwn(t, id)) ownSel++;
    else if (t.kind === 'defcontent' && t.id === id) defSel++;
    else if (t.kind === 'unknown' || ((t.kind === 'def' || t.kind === 'defm' || t.kind === 'defcontent') && !liveIds.has(t.id))) newInk++;
  }
  let ownTotal = 0, hasDefinition = false;
  for (const el of pageElements) {
    if (!isStroke(el)) continue;
    const t: any = parseTag(el?.userData);
    if (isOwn(t, id)) ownTotal++;
    if (t.kind === 'defcontent' && t.id === id) hasDefinition = true;
  }

  const ops: TermOpOption[] = [];
  if (newInk > 0) ops.push({op: 'redefine', label: 'Redefine term'});                          // REQ-420
  else if (ownSel > 0 && ownSel < ownTotal) {
    ops.push({op: 'redefine', label: 'Redefine (remove unselected strokes)'});                  // REQ-423/426
  }
  if (marker && (newInk > 0 || defSel > 0)) ops.push({op: 'assign', label: 'Assign definition'}); // REQ-430/433
  else if (marker && hasDefinition) ops.push({op: 'detach', label: 'Detach definition'});        // REQ-440
  ops.push({op: 'usages', label: 'Find usages'});                                              // REQ-410
  return {kind: 'term', symbolId: id, ops};
}
