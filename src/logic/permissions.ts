import {PluginManager} from 'sn-plugin-lib';
import {LOG, PERM_FILE_READ, PERM_FILE_WRITE, PERM_FILE_DELETE} from '../constants';

const PERMS: Array<{name: string; label: string}> = [
  {name: PERM_FILE_READ, label: 'read'},
  {name: PERM_FILE_WRITE, label: 'write'},
  {name: PERM_FILE_DELETE, label: 'delete'},
];

async function checkAndRequestAll(): Promise<string | null> {
  for (const {name, label} of PERMS) {
    try {
      const has: any = await PluginManager.hasPermission(name);
      if (has === 1) continue;
      const granted: any = await PluginManager.requestPermission(
        name,
        'Needed to read, define, reference, and rename terms in this note.',
      );
      if (granted === 1 || granted === 2) continue;
      return `Permission to ${label} the note was declined.`;
    } catch (e) {
      console.error(`${LOG} ensureNotePermission(${name}) error`, e);
      return `Permission to ${label} the note was declined.`;
    }
  }
  return null;
}

let pending: Promise<string | null> | null = null;

// REQ-170/REQ-180 (CR-046): every note-reading or note-writing code path
// calls this — including onMotionUp's tap handler, which fires far too
// often for a live SDK round-trip on every call. The actual check/request
// work runs once; every caller (first or hundredth, concurrent or years
// apart in wall-clock terms) shares the same resolved promise afterward.
// A denial is cached too, not retried per call — matches REQ-180's "cleanly
// aborted" contract; a user who changes their mind via device settings
// needs to relaunch the plugin, an accepted tradeoff (see B-076/DECISIONS.md).
export function ensureNotePermission(): Promise<string | null> {
  if (!pending) pending = checkAndRequestAll();
  return pending;
}
