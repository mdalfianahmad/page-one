// Snapshot policy (US-097-AC11).
import { SNAPSHOT_INTERVAL_MS, SNAPSHOTS_KEPT } from '../constants';

/** Due when there is no snapshot yet, the interval has passed, or the wall clock moved backwards. */
export function snapshotDue(lastSnapshotWall: number | null, nowWall: number): boolean {
  if (lastSnapshotWall === null) return true;
  return nowWall < lastSnapshotWall || nowWall - lastSnapshotWall >= SNAPSHOT_INTERVAL_MS;
}

/** All sequence numbers except the highest SNAPSHOTS_KEPT, ascending. */
export function snapshotsToPrune(seqs: number[]): number[] {
  const sorted = [...seqs].sort((a, b) => a - b);
  return sorted.slice(0, Math.max(0, sorted.length - SNAPSHOTS_KEPT));
}
