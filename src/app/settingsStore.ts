// Settings store (US-090). Values for every registered setting persist in `settings.json` in the settings folder.
import { SETTINGS_FILE_NAME } from '../core/constants';
import type { FsDriver, LogDriver } from '../platform/types';
import type { NoticeStore } from '../ui/notices/store';
import type { Json, SettingDef } from './types';

export interface SettingsStore {
  /** Reads the file once at launch. A corrupt or unreadable file is kept as `.bad` and replaced with defaults. */
  load(): Promise<void>;
  get<T extends Json = Json>(key: string): T;
  set(key: string, value: Json): Promise<void>;
  subscribe(listener: () => void): () => void;
}

const BAD_NAME = `${SETTINGS_FILE_NAME}.bad`;
export const SETTINGS_RESET_NOTICE = `Your settings could not be read, so the defaults are back. The old file was kept as ${BAD_NAME}.`;

export function createSettingsStore(deps: {
  fs: FsDriver;
  log: LogDriver;
  notices: NoticeStore;
  defs: SettingDef[];
}): SettingsStore {
  const { fs, log, notices } = deps;
  const defs = new Map(deps.defs.map((d) => [d.key, d]));
  let values: Record<string, Json> = {};
  let saved: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();

  const valueOf = (key: string): Json => {
    const def = defs.get(key);
    if (!def) throw new Error(`Unknown setting: ${key}`);
    const v = values[key];
    return v !== undefined && def.validate(v) ? v : def.default;
  };
  const snapshot = () => Object.fromEntries([...defs.keys()].map((k) => [k, valueOf(k)]));
  const persist = () => {
    // Serialised writes; a failed write is logged and the in-memory value stays.
    saved = saved
      .then(() => fs.appData.write('settings', SETTINGS_FILE_NAME, JSON.stringify({ ...values, ...snapshot() }, null, 2)))
      .catch((e: unknown) => log.event({ type: 'error', area: 'settings', error: errorText(e) }));
    return saved;
  };

  return {
    async load() {
      let text: string | null = null;
      let failure: string | null = null;
      try {
        text = await fs.appData.read('settings', SETTINGS_FILE_NAME);
        if (text !== null) {
          const parsed: unknown = JSON.parse(text);
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('Settings file is not an object');
          values = parsed as Record<string, Json>;
        }
      } catch (e) {
        failure = errorText(e);
      }
      if (failure === null) return;
      values = {};
      if (text === null) {
        // Unreadable: move it aside without reading it.
        await fs.appData.rename('settings', SETTINGS_FILE_NAME, BAD_NAME).catch(() => undefined);
      } else {
        await fs.appData.write('settings', BAD_NAME, text).catch(() => undefined);
      }
      await persist();
      await log.event({ type: 'settings_reset', path: SETTINGS_FILE_NAME, error: failure });
      notices.show({ key: 'settings-reset', text: SETTINGS_RESET_NOTICE, tone: 'error' });
      listeners.forEach((l) => l());
    },
    get: <T extends Json = Json>(key: string) => valueOf(key) as T,
    async set(key, value) {
      const def = defs.get(key);
      if (!def) throw new Error(`Unknown setting: ${key}`);
      if (!def.validate(value)) throw new Error(`Invalid value for setting ${key}`);
      values = { ...values, [key]: value };
      listeners.forEach((l) => l());
      await persist();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
