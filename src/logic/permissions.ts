import {PluginManager} from 'sn-plugin-lib';
import {LOG, PERM_FILE_READ, PERM_FILE_WRITE, PERM_FILE_DELETE} from '../constants';

const PERMS = [PERM_FILE_READ, PERM_FILE_WRITE, PERM_FILE_DELETE];

async function isGranted(name: string): Promise<boolean> {
  const has: any = await PluginManager.hasPermission(name);
  return has === 1;
}

// REQ-170/REQ-180/REQ-200: checked live on every call, never cached (a
// cache was tried and rejected — CR-046, DECISIONS.md 2026-11-28) — a
// check is a couple of ms, and a cache goes stale the moment the user
// changes a permission in device settings. No message on refusal: after a
// revoke the host's dialog routes to settings and resolves before the user
// has acted there, so the caller just cancels and the user retries.
export async function ensureNotePermission(): Promise<boolean> {
  for (const name of PERMS) {
    try {
      if (await isGranted(name)) continue;
      const granted: any = await PluginManager.requestPermission(
        name,
        'Needed to read, define, reference, and rename terms in this note.',
      );
      if (granted !== 1 && granted !== 2) return false;
    } catch (e) {
      console.error(`${LOG} ensureNotePermission(${name}) error`, e);
      return false;
    }
  }
  return true;
}

// Check only, no prompt — for the every-tap path, where a dialog the user
// didn't ask for would be spam. A plain tap navigates and needs READ only;
// its rare moved-definition repair rewrites a link delete-then-insert, so it
// checks every permission first (DELETE without WRITE would lose the link).
export async function hasPermissions(names: string[] = PERMS): Promise<boolean> {
  for (const name of names) {
    try {
      if (!(await isGranted(name))) return false;
    } catch (e) {
      console.error(`${LOG} hasPermissions(${name}) error`, e);
      return false;
    }
  }
  return true;
}
