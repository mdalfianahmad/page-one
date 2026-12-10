// Save scheduler (US-097-AC7, AC8): debounce after the last change, a maximum wait after the first
// unsaved change, and single-flight saves. Driven only through the injected clock.
import type { ClockDriver, TimerHandle } from '../../platform/types';
import { SAVE_DEBOUNCE_MS, SAVE_MAX_WAIT_MS } from '../constants';

export interface SaveScheduler {
  changed(): void;
  flush(): Promise<void>;
  dispose(): void;
}

export function createSaveScheduler(deps: { clock: ClockDriver; save: () => Promise<void> }): SaveScheduler {
  const { clock } = deps;
  let dirty = false; // changes not yet handed to a save
  let debounce: TimerHandle | null = null;
  let maxWait: TimerHandle | null = null;
  let inFlight: Promise<void> | null = null;
  let disposed = false;

  const clearTimers = () => {
    if (debounce !== null) clock.clearTimer(debounce);
    if (maxWait !== null) clock.clearTimer(maxWait);
    debounce = null;
    maxWait = null;
  };

  /** Starts a save if one is due and none is running. A save running now is followed by one more when it ends. */
  const run = (): Promise<void> => {
    if (inFlight) return inFlight;
    if (!dirty || disposed) return Promise.resolve();
    clearTimers();
    dirty = false;
    const p = (async () => {
      try {
        await deps.save();
      } catch (err) {
        dirty = true; // still unsaved: the next change or flush saves it again
        throw err;
      } finally {
        inFlight = null;
      }
    })();
    inFlight = p;
    // Changes that arrived during this save, whose timers already fired, get exactly one save now.
    p.then(
      () => { if (dirty && !disposed && debounce === null && maxWait === null) void run().catch(() => undefined); },
      () => undefined,
    );
    return p;
  };

  const fire = () => {
    clearTimers();
    void run().catch(() => undefined);
  };

  return {
    changed() {
      if (disposed) return;
      dirty = true;
      if (maxWait === null) maxWait = clock.setTimer(SAVE_MAX_WAIT_MS, fire);
      if (debounce !== null) clock.clearTimer(debounce);
      debounce = clock.setTimer(SAVE_DEBOUNCE_MS, fire);
    },
    async flush() {
      // Resolves only once nothing is pending and no save is running.
      while (!disposed) {
        if (inFlight) {
          await inFlight;
          continue;
        }
        if (!dirty) return;
        await run();
      }
    },
    dispose() {
      disposed = true;
      clearTimers();
    },
  };
}
