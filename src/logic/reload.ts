// B-086: PluginCommAPI.reloadFile() can hang forever — never resolve, never
// reject (SDK_DOC.md §2). Every reload goes through this time limit (same
// pattern as B-071's getCurrentPageNumTimeout). JS timers don't fire while
// the tablet is idle (SDK_DOC.md §6): worst case it gives up on the next
// touch — bounded either way. Structure check: test/structure/ref-links.test.ts.
import {PluginCommAPI} from 'sn-plugin-lib';
import {LOG} from '../constants';

let timeoutMs = 5000;
export function setReloadTimeoutMs(ms: number): void { timeoutMs = ms; } // tests only

export async function reloadNote(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = await Promise.race([
    PluginCommAPI.reloadFile().then(() => false, () => false),
    new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(true), timeoutMs); }),
  ]);
  clearTimeout(timer);
  if (timedOut) console.warn(`${LOG} reloadNote: reloadFile didn't return within ${timeoutMs} ms — carrying on (B-086)`);
}
