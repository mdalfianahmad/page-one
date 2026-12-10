import type { ClockDriver, TimerHandle } from '../types';

export interface FakeClock extends ClockDriver {
  /** Moves the timer clock forward, firing due timers in order. Also moves the wall clock forward. */
  advance(ms: number): void;
  /** Sets the wall clock only (it may move backwards). */
  setWall(ms: number): void;
  pendingTimers(): number;
}

export function createFakeClock(opts: { wall?: number } = {}): FakeClock {
  let wall = opts.wall ?? 0;
  let now = 0;
  let nextHandle = 1;
  const timers = new Map<TimerHandle, { at: number; fn: () => void; order: number }>();
  return {
    wallNow: () => wall,
    setTimer(ms, fn) {
      const handle = nextHandle++;
      timers.set(handle, { at: now + Math.max(0, ms), fn, order: handle });
      return handle;
    },
    clearTimer(handle) {
      timers.delete(handle);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next: [TimerHandle, { at: number; fn: () => void; order: number }] | undefined;
        for (const entry of timers) {
          if (entry[1].at > end) continue;
          if (!next || entry[1].at < next[1].at || (entry[1].at === next[1].at && entry[1].order < next[1].order)) next = entry;
        }
        if (!next) break;
        timers.delete(next[0]);
        wall += next[1].at - now;
        now = next[1].at;
        next[1].fn();
      }
      wall += end - now;
      now = end;
    },
    setWall(ms) {
      wall = ms;
    },
    pendingTimers: () => timers.size,
  };
}
