import { describe, expect, test } from 'vitest';
import { createSaveScheduler } from '../../../src/core/sync';
import { createFakeClock } from '../../../src/platform/fake/clock';
import { SAVE_DEBOUNCE_MS, SAVE_MAX_WAIT_MS } from '../../../src/core/constants';

const tick = () => new Promise<void>((r) => queueMicrotask(r)).then(() => new Promise<void>((r) => queueMicrotask(r)));

function setup() {
  const clock = createFakeClock();
  const saves: number[] = [];
  const pending: Array<() => void> = [];
  let manual = false;
  const s = createSaveScheduler({
    clock,
    save: () => {
      saves.push(clock.wallNow()); // fake clock time of the save request
      if (!manual) return Promise.resolve();
      return new Promise<void>((r) => pending.push(r));
    },
  });
  const advance = (ms: number) => clock.advance(ms);
  return { clock, s, saves, advance, pending, setManual: (m: boolean) => { manual = m; } };
}

describe('save scheduler', () => {
  test('US-097-AC7: a save is requested 1,000 ms after the last change', () => {
    const { s, saves, advance } = setup();
    s.changed();
    advance(400);
    s.changed();
    advance(SAVE_DEBOUNCE_MS - 1);
    expect(saves).toEqual([]);
    advance(1);
    expect(saves).toEqual([400 + SAVE_DEBOUNCE_MS]);
    advance(20_000);
    expect(saves).toHaveLength(1);
  });

  test('US-097-AC7: during continuous changes a save happens no later than 5,000 ms after the first unsaved change', async () => {
    const { s, saves, advance } = setup();
    for (let i = 0; i < 100; i++) {
      s.changed();
      advance(200);
      await tick();
    }
    // First change at 0, so saves land at 5,000, then 5,000 after each next first unsaved change.
    expect(saves[0]).toBe(SAVE_MAX_WAIT_MS);
    for (let i = 1; i < saves.length; i++) expect(saves[i]! - saves[i - 1]!).toBeLessThanOrEqual(SAVE_MAX_WAIT_MS + 200);
    expect(saves.length).toBeGreaterThanOrEqual(3);
  });

  test('US-097-AC8: saves are single-flight; changes during a save cause exactly one further save', async () => {
    const { s, saves, advance, pending, setManual } = setup();
    setManual(true);
    s.changed();
    advance(SAVE_DEBOUNCE_MS);
    expect(saves).toHaveLength(1);
    for (let i = 0; i < 25; i++) {
      s.changed();
      advance(300); // timers fire during the save
      await tick();
    }
    expect(saves).toHaveLength(1); // never two saves at once
    pending.shift()!();
    await tick();
    advance(SAVE_DEBOUNCE_MS);
    await tick();
    expect(saves).toHaveLength(2);
    pending.shift()!();
    await tick();
    advance(60_000);
    await tick();
    expect(saves).toHaveLength(2);
  });

  test('US-097-AC8: a short save with changes arriving during it gives exactly one further save', async () => {
    const { s, saves, advance, pending, setManual } = setup();
    setManual(true);
    s.changed();
    advance(SAVE_DEBOUNCE_MS);
    s.changed();
    s.changed();
    s.changed();
    pending.shift()!();
    await tick();
    advance(60_000);
    await tick();
    expect(saves).toHaveLength(2);
  });

  test('US-097-AC8: flush saves pending changes now and resolves after the save lands; nothing pending means no save', async () => {
    const { s, saves } = setup();
    await s.flush();
    expect(saves).toHaveLength(0);
    s.changed();
    await s.flush();
    expect(saves).toHaveLength(1);
  });

  test('US-097-AC8: flush during a save with changes waiting resolves only after the further save lands', async () => {
    const { s, saves, advance, pending, setManual } = setup();
    setManual(true);
    s.changed();
    advance(SAVE_DEBOUNCE_MS);
    s.changed();
    advance(SAVE_MAX_WAIT_MS); // its timers fire while the first save is still running
    let done = false;
    const f = s.flush().then(() => { done = true; });
    pending.shift()!();
    await tick();
    await tick();
    expect(saves).toHaveLength(2);
    expect(done).toBe(false);
    pending.shift()!();
    await f;
    expect(done).toBe(true);
    expect(saves).toHaveLength(2);
  });
});
