import { LOG } from '../constants';

// Single-flight guard shared by the button handler (collapse / expand /
// recollapse) and the motion-driven live redraw. Both mutate the note via
// insert/delete/reloadFile; running two sequences concurrently interleaves their
// writes and corrupts the note. Whoever holds the guard runs; others back off.
//
// Self-healing: a crash mid-operation never runs the `finally` that releases the
// guard, and handleMainAction's setTimeout watchdog doesn't fire while the host
// is dead/idle (JS timers need a pumped loop). So track WHEN the guard was
// acquired and let a sufficiently stale guard be reacquired regardless — this
// doesn't depend on any timer firing.
const STALE_MS = 90000; // longer than any legitimate operation

let busySince: number | null = null;

// Identifies a specific acquisition (B-039 revision 4). Needed because
// `pickerBridge.ts`'s `cancelPending()` resolves an orphaned invocation's
// `openPicker`/`showMessage` Promise so its own `await` can unblock and
// its cleanup can run — but that lets the *old* invocation's code keep
// executing after a *new* one has already acquired the guard. Without a
// token, the old invocation's own `finally` block (`releaseBusy();
// setIdle(); closePluginView();`) would unconditionally clobber whatever
// the new invocation has since set up — confirmed on-device: the new
// "Working…" overlay never appeared because the superseded invocation's
// `setIdle()` ran right after it. Callers must carry the returned token
// through to their own cleanup and check `isCurrent` before touching any
// shared state.
let generation = 0;

export function acquireBusy(): number | false {
  if (busySince !== null) {
    if (Date.now() - busySince < STALE_MS) return false;
    console.error(`${LOG} busy guard stale (held >${STALE_MS / 1000}s) — self-healing`);
  }
  busySince = Date.now();
  return ++generation;
}

// With no token: unconditional release (used when we already know the
// guard is being force-reclaimed, e.g. `cleanupOrphanedPicker`). With a
// token: only releases if it still matches the current generation — a
// superseded invocation calling this after a newer one has taken over is
// a harmless no-op instead of a clobber.
export function releaseBusy(token?: number): void {
  if (token === undefined || token === generation) {
    busySince = null;
  }
}

export function isBusy(): boolean {
  return busySince !== null;
}

// True if `token` is still the current generation — gate a handler's own
// state cleanup (setIdle/closePluginView, not just the busy guard) on
// this before touching anything shared, so a superseded invocation skips
// its cleanup entirely rather than clobbering the invocation that
// superseded it.
export function isCurrent(token: number): boolean {
  return token === generation;
}
