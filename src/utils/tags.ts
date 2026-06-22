import {TAG_DEF, TAG_DEFM, TAG_REF, TAG_TABLE, TAG_HL} from '../constants';
import {ParsedTag, SymbolTable} from '../model/types';

// ---- builders ---------------------------------------------------------------

export function buildDefTag(id: string): string {
  return TAG_DEF + id;
}

export function buildDefmTag(id: string): string {
  return TAG_DEFM + id;
}

export function buildRefTag(id: string, refId: string): string {
  return TAG_REF + id + ':' + refId;
}

export function buildTableTag(table: SymbolTable): string {
  return TAG_TABLE + JSON.stringify(table);
}

export function buildHlTag(page: number): string {
  return TAG_HL + String(page);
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

  return {kind: 'unknown'};
}
