// Outside-change detection (US-097-AC9, AC10): settle after the last file event, apply only after a
// byte-identical re-read, and ignore content whose hash is what the app last wrote.
import type { ClockDriver, TimerHandle } from '../../platform/types';
import { OUTSIDE_CHANGE_SETTLE_MS, STABLE_REREAD_MS } from '../constants';

export interface ChangeDetector {
  fileEvent(): void;
  dispose(): void;
}

export function createChangeDetector(deps: {
  clock: ClockDriver;
  read: () => Promise<string>;
  lastWrittenHash: () => string | null;
  hash: (text: string) => Promise<string>;
  apply: (text: string) => void;
}): ChangeDetector {
  const { clock } = deps;
  let timer: TimerHandle | null = null;
  let generation = 0; // a newer event or dispose makes older reads stale
  let disposed = false;

  const schedule = (ms: number, fn: () => void) => {
    if (timer !== null) clock.clearTimer(timer);
    timer = clock.setTimer(ms, () => {
      timer = null;
      fn();
    });
  };

  const settle = () => {
    const gen = generation;
    schedule(OUTSIDE_CHANGE_SETTLE_MS, () => {
      void (async () => {
        const first = await deps.read();
        if (gen !== generation) return;
        schedule(STABLE_REREAD_MS, () => {
          void (async () => {
            const second = await deps.read();
            if (gen !== generation) return;
            if (second !== first) {
              settle(); // still changing: the wait restarts
              return;
            }
            const h = await deps.hash(second);
            if (gen !== generation) return;
            if (h === deps.lastWrittenHash()) return; // our own write
            deps.apply(second);
          })().catch(() => undefined); // an unreadable file is reported by the caller's read
        });
      })().catch(() => undefined);
    });
  };

  return {
    fileEvent() {
      if (disposed) return;
      generation += 1;
      settle();
    },
    dispose() {
      disposed = true;
      generation += 1;
      if (timer !== null) clock.clearTimer(timer);
      timer = null;
    },
  };
}
