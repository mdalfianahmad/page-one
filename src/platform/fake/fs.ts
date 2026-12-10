import { DriverError, type AppDataArea, type DriverErrorKind, type FileEvent, type FsDriver, type SnapshotEntry } from '../types';

type Op = 'read' | 'writeAtomic' | 'appData.read' | 'appData.write' | 'appData.append' | 'writeSibling' | 'snapshots.write';

export interface FakeFs extends FsDriver {
  /** Puts a file in place and grants it, as a dialog would. */
  putScript(path: string, text: string): void;
  /** Changes a file as an outside tool would, and fires watch events. */
  outsideWrite(path: string, text: string): void;
  outsideRemove(path: string): void;
  textOf(path: string): string | undefined;
  /** The next call of `op` rejects with `kind`. */
  failNext(op: Op, kind: DriverErrorKind, message?: string): void;
  appDataNames(area: AppDataArea): string[];
  /** Paths in the recent list kept natively, oldest first. */
  recent: Set<string>;
}

const SIBLING = /^(?:.+\.recovered-\d+\.fountain|PAGE-ONE-FORMAT\.md)$/;
const SAFE_NAME = /^[^/\\]+$/;

const dirOf = (p: string) => p.slice(0, Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\')));
const baseName = (p: string) => p.slice(Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\')) + 1);
const stem = (p: string) => baseName(p).replace(/\.fountain$/i, '');

/** In-memory file system with the same grant rules as the native module. */
export function createFakeFs(): FakeFs {
  const files = new Map<string, Uint8Array>();
  const granted = new Set<string>();
  const appData: Record<AppDataArea, Map<string, string>> = { settings: new Map(), log: new Map() };
  const snapshots = new Map<string, Map<number, string>>();
  const watchers = new Map<string, Set<(e: FileEvent) => void>>();
  const failures = new Map<Op, DriverError>();
  const recent = new Set<string>();
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const maybeFail = (op: Op, path?: string) => {
    const err = failures.get(op);
    if (err) {
      failures.delete(op);
      throw new DriverError(err.kind, err.message, path);
    }
  };
  const allowed = (path: string) => {
    if (path.split(/[/\\]/).includes('..')) return false;
    if (granted.has(path)) return true;
    const dir = dirOf(path);
    return SIBLING.test(baseName(path)) && [...granted].some((g) => dirOf(g) === dir);
  };
  const check = (path: string) => {
    if (!allowed(path)) throw new DriverError('not_granted', 'Path is not allowed', path);
  };
  const emit = (path: string, kind: FileEvent['kind']) => watchers.get(path)?.forEach((cb) => cb({ path, kind }));
  const checkName = (name: string) => {
    if (!SAFE_NAME.test(name) || name === '..' || name === '.') throw new DriverError('invalid_name', 'Name is not allowed');
  };

  return {
    recent,
    async read(path) {
      check(path);
      maybeFail('read', path);
      const data = files.get(path);
      if (!data) throw new DriverError('not_found', 'No such file', path);
      return data.slice();
    },
    async stat(path) {
      check(path);
      const data = files.get(path);
      return data ? { size: data.length, mtimeMs: 0, readonly: false } : null;
    },
    async writeAtomic(path, text) {
      check(path);
      maybeFail('writeAtomic', path);
      files.set(path, enc.encode(text));
    },
    async watch(path, onEvent) {
      check(path);
      const set = watchers.get(path) ?? new Set();
      set.add(onEvent);
      watchers.set(path, set);
      return () => set.delete(onEvent);
    },
    async grantRecent(path) {
      if (!recent.has(path)) throw new DriverError('not_granted', 'Path is not in the recent list', path);
      granted.add(path);
    },
    recentList: async () => [...recent].reverse(),
    recentRemove: async (path) => void recent.delete(path),
    async listSiblings(scriptPath) {
      check(scriptPath);
      const dir = dirOf(scriptPath);
      return [...files.keys()].filter((p) => dirOf(p) === dir && SIBLING.test(baseName(p))).map(baseName).sort();
    },
    async writeSibling(scriptPath, name, text) {
      check(scriptPath);
      if (!SIBLING.test(name) || !SAFE_NAME.test(name)) throw new DriverError('invalid_name', 'Sibling name is not allowed');
      maybeFail('writeSibling', scriptPath);
      const path = `${dirOf(scriptPath)}/${name}`;
      files.set(path, enc.encode(text));
      return path;
    },
    snapshots: {
      async list(scriptPath) {
        check(scriptPath);
        const m = snapshots.get(scriptPath) ?? new Map();
        return [...m.keys()].sort((a, b) => a - b).map((seq): SnapshotEntry => ({ seq, name: `${stem(scriptPath)}.${String(seq).padStart(6, '0')}.fountain` }));
      },
      async write(scriptPath, seq, text) {
        check(scriptPath);
        maybeFail('snapshots.write', scriptPath);
        const m = snapshots.get(scriptPath) ?? new Map<number, string>();
        m.set(seq, text);
        snapshots.set(scriptPath, m);
        return { seq, name: `${stem(scriptPath)}.${String(seq).padStart(6, '0')}.fountain` };
      },
      async remove(scriptPath, seq) {
        check(scriptPath);
        snapshots.get(scriptPath)?.delete(seq);
      },
    },
    appData: {
      async read(area, name) {
        checkName(name);
        maybeFail('appData.read');
        return appData[area].get(name) ?? null;
      },
      async write(area, name, text) {
        checkName(name);
        maybeFail('appData.write');
        appData[area].set(name, text);
      },
      async append(area, name, text) {
        checkName(name);
        maybeFail('appData.append');
        appData[area].set(name, (appData[area].get(name) ?? '') + text);
      },
      async size(area, name) {
        checkName(name);
        return enc.encode(appData[area].get(name) ?? '').length;
      },
      async rename(area, from, to) {
        checkName(from);
        checkName(to);
        const v = appData[area].get(from);
        if (v === undefined) return;
        appData[area].delete(from);
        appData[area].set(to, v);
      },
      async remove(area, name) {
        checkName(name);
        appData[area].delete(name);
      },
    },
    putScript(path, text) {
      granted.add(path);
      recent.delete(path);
      recent.add(path);
      files.set(path, enc.encode(text));
    },
    outsideWrite(path, text) {
      const existed = files.has(path);
      files.set(path, enc.encode(text));
      emit(path, existed ? 'modify' : 'create');
    },
    outsideRemove(path) {
      files.delete(path);
      emit(path, 'remove');
    },
    textOf(path) {
      const data = files.get(path);
      return data ? dec.decode(data) : undefined;
    },
    failNext(op, kind, message = kind) {
      failures.set(op, new DriverError(kind, message));
    },
    appDataNames: (area) => [...appData[area].keys()],
  };
}
