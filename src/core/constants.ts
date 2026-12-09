// Timing constants (PRD: Shared contracts). All timing reads these through the clock driver.

export const SAVE_DEBOUNCE_MS = 1_000;
export const SAVE_MAX_WAIT_MS = 5_000;
export const SAVE_RETRY_MS = 10_000;
export const OUTSIDE_CHANGE_SETTLE_MS = 150;
export const STABLE_REREAD_MS = 50;
export const SNAPSHOT_INTERVAL_MS = 10 * 60 * 1_000;
export const SNAPSHOTS_KEPT = 30;
export const UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1_000;
export const UPDATE_REEVALUATE_MS = 60 * 60 * 1_000;
export const FOCUS_BAR_HIDE_MS = 2_000;

// Foundation services
export const LOG_FILE_NAME = 'app.log';
export const LOG_ROTATE_BYTES = 1024 * 1024;
export const LOG_FILES_KEPT = 3;
export const SETTINGS_FILE_NAME = 'settings.json';
export const MAX_VISIBLE_NOTICES = 3;

// Page layout
export const LINES_PER_PAGE = { letter: 52, a4: 56 } as const;
