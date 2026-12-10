// Sync logic (PRD: Sync logic, US-097). Pure logic behind injected interfaces: no file access, no real timers.
export { merge3, type MergeConflict, type MergeResult } from './merge';
export { createSaveScheduler, type SaveScheduler } from './scheduler';
export { createChangeDetector, type ChangeDetector } from './detector';
export { snapshotDue, snapshotsToPrune } from './snapshots';
export { recoveryFileName } from './recovery';
export { sha256Hex } from './sha256';
