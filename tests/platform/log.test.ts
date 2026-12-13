import { describe, expect, test, expectTypeOf } from 'vitest';
import { createLog } from '../../src/platform/log';
import { createFakeClock, createFakeFs } from '../../src/platform/fake';
import type { LogEvent } from '../../src/platform/types';
import { LOG_FILE_NAME, LOG_ROTATE_BYTES } from '../../src/core/constants';
import { fixtureSentences, fixtureText } from '../support/fixtures';

const T0 = Date.UTC(2031, 4, 6, 7, 8, 9, 10);
const SCRIPT = '/Users/writer/Scripts/late-shift.fountain';

function setup() {
  const fs = createFakeFs();
  const clock = createFakeClock({ wall: T0 });
  const log = createLog({ fs, clock });
  const lines = async () => ((await fs.appData.read('log', LOG_FILE_NAME)) ?? '').split('\n').filter(Boolean);
  return { fs, clock, log, lines };
}

const ALL_EVENTS: LogEvent[] = [
  { type: 'save_failed', path: SCRIPT, error: 'No space left on device (os error 28)' },
  { type: 'outside_change_applied', path: SCRIPT },
  { type: 'merge_conflict', path: SCRIPT, count: 2 },
  { type: 'update_check', result: 'available', version: '1.0.1', error: null },
  { type: 'update_install', result: 'installed', version: '1.0.1', error: null },
  { type: 'settings_reset', path: '/AppData/settings.json', error: 'Unexpected token' },
  { type: 'script_opened', path: SCRIPT, count: 3 },
];

describe('log', () => {
  test('US-093-AC1: each required event appends exactly one line stamped with the injected clock', async () => {
    const { log, clock, lines } = setup();
    for (const [i, e] of ALL_EVENTS.entries()) {
      clock.setWall(T0 + i * 1000);
      await log.event(e);
      const now = await lines();
      expect(now).toHaveLength(i + 1);
      expect(now[i]).toMatch(new RegExp(`^${new Date(T0 + i * 1000).toISOString().replace(/\./g, '\\.')} ${e.type}\\b`));
    }
    const text = (await lines()).join('\n');
    expect(text).toContain('save_failed path="/Users/writer/Scripts/late-shift.fountain" error="No space left on device (os error 28)"');
    expect(text).toContain('merge_conflict path="/Users/writer/Scripts/late-shift.fountain" count=2');
    expect(text).toContain('update_check result=available version=1.0.1');
    expect(text).toContain('update_install result=installed version=1.0.1');
    expect(text).toContain('settings_reset path="/AppData/settings.json"');
    expect(text).toContain('script_opened path="/Users/writer/Scripts/late-shift.fountain" count=3');
  });

  test('US-093-AC1: a line break inside error text cannot start a second line', async () => {
    const { log, lines } = setup();
    await log.event({ type: 'save_failed', path: SCRIPT, error: 'first\nsecond' });
    expect(await lines()).toHaveLength(1);
  });

  test('US-093-AC2: the log rotates at 1 MB and keeps the 3 most recent files', async () => {
    const { log, fs } = setup();
    const error = 'x'.repeat(1000);
    let marker = 0;
    // Write about 4.5 MB: enough for several rotations.
    for (let i = 0; i < 4600; i++) {
      marker = i;
      await log.event({ type: 'save_failed', path: `/s/${i}.fountain`, error });
    }
    const names = fs.appDataNames('log').sort();
    expect(names).toEqual(['app.log', 'app.log.1', 'app.log.2']);
    for (const n of names) expect(await fs.appData.size('log', n)).toBeLessThanOrEqual(LOG_ROTATE_BYTES);
    expect(await fs.appData.size('log', 'app.log.1')).toBeGreaterThan(LOG_ROTATE_BYTES - 1200);
    const current = (await fs.appData.read('log', 'app.log')) ?? '';
    expect(current).toContain(`/s/${marker}.fountain`);
    const all = (await Promise.all(names.map((n) => fs.appData.read('log', n)))).join('');
    expect(all).not.toContain('/s/0.fountain"'); // the oldest lines were discarded
  });

  test('US-093-AC3: the log interface has no parameter that can carry script content', () => {
    type Fields = LogEvent extends infer E ? (E extends unknown ? keyof E : never) : never;
    expectTypeOf<Fields>().toEqualTypeOf<'type' | 'path' | 'error' | 'count' | 'result' | 'version' | 'area' | 'tool' | 'action' | 'kind'>();
    // No other method than event(): there is no free-text message parameter.
    const { log } = setup();
    expect(Object.keys(log)).toEqual(['event']);
  });

  test('US-093-AC3: after the late-shift open, edit, and conflict scenarios no fixture sentence is in the log', async () => {
    const { log, lines } = setup();
    const scenarioDir = import.meta.glob<{ default: (l: typeof log, script: string, path: string) => Promise<void> }>(
      '../log-scenarios/*.ts',
      { eager: true },
    );
    const scenarios = Object.values(scenarioDir);
    expect(scenarios.length).toBeGreaterThanOrEqual(3);
    for (const s of scenarios) await s.default(log, fixtureText('late-shift.fountain'), SCRIPT);
    const out = (await lines()).join('\n');
    expect(out.length).toBeGreaterThan(0);
    const sentences = fixtureSentences('late-shift.fountain');
    expect(sentences.length).toBeGreaterThan(20);
    for (const s of sentences) expect(out).not.toContain(s);
  });
});
