import {TAG_DEF, TAG_DEFM, TAG_DEFMARK, TAG_REF, TAG_REFMARK, TAG_TABLE, TAG_HL, TAG_WARN} from '../constants';
import {ParsedTag, SymbolTable} from '../model/types';
// TAG_TABLE is kept for parseTag backward compatibility (legacy carrier strokes on old notes).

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

export function buildRefTag(id: string, refId: string): string {
  return TAG_REF + id + ':' + refId;
}

export function buildRefMarkTag(id: string, refId: string): string {
  return TAG_REFMARK + id + ':' + refId;
}


export function buildHlTag(page: number): string {
  return TAG_HL + String(page);
}

export function buildWarnTag(id: string): string {
  return TAG_WARN + id;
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

  if (userData.startsWith(TAG_REF)) {
    const rest = userData.slice(TAG_REF.length);
    // rest = "<id>:<refId>" — split at the LAST colon so ids with colons are safe
    const sep = rest.lastIndexOf(':');
    if (sep > 0) {
      return {kind: 'ref', id: rest.slice(0, sep), refId: rest.slice(sep + 1)};
    }
    return {kind: 'unknown'};
  }

  if (userData.startsWith(TAG_REFMARK)) {
    const rest = userData.slice(TAG_REFMARK.length);
    const sep = rest.lastIndexOf(':');
    if (sep > 0) {
      return {kind: 'refmark', id: rest.slice(0, sep), refId: rest.slice(sep + 1)};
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
    const id = userData.slice(TAG_WARN.length);
    return id ? {kind: 'warn', id} : {kind: 'unknown'};
  }

  return {kind: 'unknown'};
}
