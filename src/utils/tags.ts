import {TAG_DEF, TAG_DEFM, TAG_DEFMARK, TAG_REF, TAG_REFPAD, TAG_REFLINK, TAG_DEFLINE, TAG_DEFCONTENT, TAG_TABLE, TAG_HL, TAG_WARN, TAG_REPORT, TAG_USAGES_REPORT} from '../constants';
import {ParsedTag, SymbolTable} from '../model/types';
// TAG_TABLE is kept for parseTag backward compatibility (legacy carrier strokes on old notes).

// ---- id generation ------------------------------------------------------------

export function makeRefId(): string {
  return 'ref_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
}

// ---- builders ---------------------------------------------------------------

export function buildDefTag(id: string): string {
  return TAG_DEF + id;
}

export function buildDefmTag(id: string): string {
  return TAG_DEFM + id;
}

export function buildDefMarkTag(id: string): string {
  return TAG_DEFMARK + id;
}

export function buildDefLineTag(id: string): string {
  return TAG_DEFLINE + id;
}

export function buildDefContentTag(id: string): string {
  return TAG_DEFCONTENT + id;
}

export function buildRefTag(id: string, refId: string): string {
  return TAG_REF + id + ':' + refId;
}

export function buildRefPadTag(id: string, refId: string): string {
  return TAG_REFPAD + id + ':' + refId;
}

export function buildRefLinkTag(id: string, refId: string): string {
  return TAG_REFLINK + id + ':' + refId;
}

export function buildHlTag(page: number): string {
  return TAG_HL + String(page);
}

export function buildWarnTag(id: string, refId: string): string {
  return TAG_WARN + id + ':' + refId;
}

export function buildReportTag(): string {
  return TAG_REPORT;
}

export function buildUsagesReportTag(): string {
  return TAG_USAGES_REPORT;
}

// ---- parser -----------------------------------------------------------------

export function parseTag(userData: string | null | undefined): ParsedTag {
  if (!userData) return {kind: 'unknown'};

  if (userData.startsWith(TAG_DEF)) {
    const id = userData.slice(TAG_DEF.length);
    return id ? {kind: 'def', id} : {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_DEFM)) {
    const id = userData.slice(TAG_DEFM.length);
    return id ? {kind: 'defm', id} : {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_DEFMARK)) {
    const id = userData.slice(TAG_DEFMARK.length);
    return id ? {kind: 'defmark', id} : {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_DEFLINE)) {
    const id = userData.slice(TAG_DEFLINE.length);
    return id ? {kind: 'defline', id} : {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_DEFCONTENT)) {
    const id = userData.slice(TAG_DEFCONTENT.length);
    return id ? {kind: 'defcontent', id} : {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_REFLINK)) {
    const rest = userData.slice(TAG_REFLINK.length);
    const sep = rest.lastIndexOf(':');
    if (sep > 0) {
      return {kind: 'reflink', id: rest.slice(0, sep), refId: rest.slice(sep + 1)};
    }
    return {kind: 'unknown'};
  }

  // Checked before TAG_REF: distinct literal prefixes ('TD_REFPAD:' vs
  // 'TD_REF:') so there's no ambiguity either way, but checking the more
  // specific one first reads clearer.
  if (userData.startsWith(TAG_REFPAD)) {
    const rest = userData.slice(TAG_REFPAD.length);
    const sep = rest.lastIndexOf(':');
    if (sep > 0) {
      return {kind: 'refpad', id: rest.slice(0, sep), refId: rest.slice(sep + 1)};
    }
    return {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_REF)) {
    const rest = userData.slice(TAG_REF.length);
    // rest = "<id>:<refId>" — split at the LAST colon so ids with colons are safe
    const sep = rest.lastIndexOf(':');
    if (sep > 0) {
      return {kind: 'ref', id: rest.slice(0, sep), refId: rest.slice(sep + 1)};
    }
    return {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_TABLE)) {
    try {
      const table = JSON.parse(userData.slice(TAG_TABLE.length)) as SymbolTable;
      if (Array.isArray(table.symbols)) return {kind: 'table', table};
    } catch {}
    return {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_HL)) {
    const page = parseInt(userData.slice(TAG_HL.length), 10);
    if (!isNaN(page)) return {kind: 'hl', page};
    return {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_WARN)) {
    const rest = userData.slice(TAG_WARN.length);
    const sep = rest.lastIndexOf(':');
    if (sep > 0) {
      return {kind: 'warn', id: rest.slice(0, sep), refId: rest.slice(sep + 1)};
    }
    return {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_REPORT)) {
    return {kind: 'report'};
  }

  if (userData.startsWith(TAG_USAGES_REPORT)) {
    return {kind: 'usagesReport'};
  }

  return {kind: 'unknown'};
}
