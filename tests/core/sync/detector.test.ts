import { describe, expect, test } from 'vitest';
import { createChangeDetector, sha256Hex } from '../../../src/core/sync';
import { createFakeClock } from '../../../src/platform/fake/clock';
import { OUTSIDE_CHANGE_SETTLE_MS, STABLE_REREAD_MS } from '../../../src/core/constants';

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function setup(initial: string) {
  const clock = createFakeClock();
  let disk = initial;
  let lastWritten: string | null = null;
  const reads: number[] = [];
  const applied: string[] = [];
  const d = createChangeDetector({
    clock,
    read: async () => { reads.push(clock.wallNow()); return disk; },
    lastWrittenHash: () => lastWritten,
    hash: sha256Hex,
    apply: (t) => applied.push(t),
  });
  const advance = async (ms: number) => { clock.advance(ms); await flush(); };
  return {
    d, applied, reads, advance,
    setDisk: (t: string) => { disk = t; },
    setLastWritten: async (t: string) => { lastWritten = await sha256Hex(t); },
  };
}

describe('change detector', () => {
  test('US-097-AC9: a file event whose content hash equals the last written hash is ignored', async () => {
    const h = setup('ours\n');
    await h.setLastWritten('ours\n');
    h.d.fileEvent();
    await h.advance(OUTSIDE_CHANGE_SETTLE_MS);
    await h.advance(STABLE_REREAD_MS);
    await h.advance(1_000);
    expect(h.reads.length).toBeGreaterThan(0); // it did look
    expect(h.applied).toEqual([]);
  });

  test('US-097-AC9: a file event with different content is applied', async () => {
    const h = setup('ours\n');
    await h.setLastWritten('ours\n');
    h.setDisk('theirs\n');
    h.d.fileEvent();
    await h.advance(OUTSIDE_CHANGE_SETTLE_MS);
    await h.advance(STABLE_REREAD_MS);
    expect(h.applied).toEqual(['theirs\n']);
  });

  test('US-097-AC10: read 150 ms after the last event, applied after an identical re-read 50 ms later', async () => {
    const h = setup('v1\n');
    h.d.fileEvent();
    await h.advance(100);
    h.d.fileEvent(); // restarts the settle wait
    await h.advance(OUTSIDE_CHANGE_SETTLE_MS - 1);
    expect(h.reads).toEqual([]);
    await h.advance(1);
    expect(h.reads).toEqual([100 + OUTSIDE_CHANGE_SETTLE_MS]);
    expect(h.applied).toEqual([]);
    await h.advance(STABLE_REREAD_MS - 1);
    expect(h.applied).toEqual([]);
    await h.advance(1);
    expect(h.reads).toEqual([250, 250 + STABLE_REREAD_MS]);
    expect(h.applied).toEqual(['v1\n']);
  });

  test('US-097-AC10: if the second read differs, nothing is applied and the wait restarts', async () => {
    const h = setup('half\n');
    h.d.fileEvent();
    await h.advance(OUTSIDE_CHANGE_SETTLE_MS);
    h.setDisk('half and more\n'); // still being written
    await h.advance(STABLE_REREAD_MS);
    expect(h.applied).toEqual([]);
    await h.advance(OUTSIDE_CHANGE_SETTLE_MS - 1);
    expect(h.reads).toHaveLength(2);
    await h.advance(1);
    expect(h.reads).toHaveLength(3);
    await h.advance(STABLE_REREAD_MS);
    expect(h.reads).toHaveLength(4);
    expect(h.applied).toEqual(['half and more\n']);
  });

  test('US-097-AC10: dispose stops pending reads', async () => {
    const h = setup('x\n');
    h.d.fileEvent();
    h.d.dispose();
    await h.advance(5_000);
    expect(h.reads).toEqual([]);
    expect(h.applied).toEqual([]);
  });
});
