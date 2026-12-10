import { describe, expect, test } from 'vitest';
import { snapshotDue, snapshotsToPrune } from '../../../src/core/sync';
import { SNAPSHOT_INTERVAL_MS, SNAPSHOTS_KEPT } from '../../../src/core/constants';

const T0 = 1_700_000_000_000; // fixed wall time, not the real clock

describe('snapshot policy', () => {
  test('US-097-AC11: due when at least 10 minutes have passed since the last snapshot', () => {
    expect(snapshotDue(T0, T0)).toBe(false);
    expect(snapshotDue(T0, T0 + SNAPSHOT_INTERVAL_MS - 1)).toBe(false);
    expect(snapshotDue(T0, T0 + SNAPSHOT_INTERVAL_MS)).toBe(true);
    expect(snapshotDue(T0, T0 + 3 * SNAPSHOT_INTERVAL_MS)).toBe(true);
  });

  test('US-097-AC11: due when the clock moved backwards', () => {
    expect(snapshotDue(T0, T0 - 1)).toBe(true);
    expect(snapshotDue(T0, T0 - 86_400_000)).toBe(true);
  });

  test('US-097-AC11: due when the script has no snapshot yet', () => {
    expect(snapshotDue(null, T0)).toBe(true);
  });

  test('US-097-AC11: pruning keeps the 30 highest sequence numbers', () => {
    const seqs = Array.from({ length: 45 }, (_, i) => i + 1).reverse(); // unsorted input
    const pruned = snapshotsToPrune(seqs);
    expect(pruned).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    const kept = seqs.filter((s) => !pruned.includes(s));
    expect(kept).toHaveLength(SNAPSHOTS_KEPT);
    expect(Math.min(...kept)).toBe(16);
  });

  test('US-097-AC11: pruning with gaps and at or below the limit', () => {
    expect(snapshotsToPrune([])).toEqual([]);
    expect(snapshotsToPrune(Array.from({ length: SNAPSHOTS_KEPT }, (_, i) => i * 7))).toEqual([]);
    const gappy = [5, 1000, 3, 2000, ...Array.from({ length: 29 }, (_, i) => 100 + i)];
    expect(snapshotsToPrune(gappy)).toEqual([3, 5, 100]);
  });
});
