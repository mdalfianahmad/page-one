import { DriverError } from '../types';
import type {
  DialogDriver,
  FolderTarget,
  LaunchArgs,
  SelfTestResult,
  ShellDriver,
  UpdateOffer,
  UpdaterDriver,
  WindowBounds,
  WindowDriver,
} from '../types';

export interface FakeDialog extends DialogDriver {
  /** Paths the next dialogs will return, in order (null means cancelled). */
  answers: (string | null)[];
  onGrant?: (path: string) => void;
}

export function createFakeDialog(): FakeDialog {
  const d: FakeDialog = {
    answers: [],
    async openScript() {
      const p = d.answers.shift() ?? null;
      if (p) d.onGrant?.(p);
      return p;
    },
    async saveScript() {
      const p = d.answers.shift() ?? null;
      if (p) d.onGrant?.(p);
      return p;
    },
  };
  return d;
}

export interface FakeWindow extends WindowDriver {
  focus(focused: boolean): void;
  drop(path: string): void;
  requestClose(): void;
  closed: boolean;
  args: LaunchArgs;
  selfTestResults: SelfTestResult[] | null;
}

export function createFakeWindow(): FakeWindow {
  const focusCbs = new Set<(f: boolean) => void>();
  const dropCbs = new Set<(p: string) => void>();
  const closeCbs = new Set<() => void>();
  let fullscreen = false;
  let bounds: WindowBounds = { width: 1440, height: 900, x: 0, y: 0 };
  const w: FakeWindow = {
    closed: false,
    args: { scriptPath: null, selfTest: null },
    selfTestResults: null,
    isFullscreen: async () => fullscreen,
    setFullscreen: async (on) => void (fullscreen = on),
    getBounds: async () => ({ ...bounds }),
    setBounds: async (b) => void (bounds = { ...b }),
    onFocusChange: (cb) => (focusCbs.add(cb), () => focusCbs.delete(cb)),
    onFileDrop: (cb) => (dropCbs.add(cb), () => dropCbs.delete(cb)),
    onCloseRequested: (cb) => (closeCbs.add(cb), () => closeCbs.delete(cb)),
    close: async () => void (w.closed = true),
    launchArgs: async () => w.args,
    finishSelfTest: async (results) => void (w.selfTestResults = results),
    focus: (f) => focusCbs.forEach((cb) => cb(f)),
    drop: (p) => dropCbs.forEach((cb) => cb(p)),
    requestClose: () => closeCbs.forEach((cb) => cb()),
  };
  return w;
}

export interface FakeUpdater extends UpdaterDriver {
  fallback: boolean;
  version: string;
  /** What the next check returns or throws. */
  offer: UpdateOffer | null | DriverError;
  downloadError: DriverError | null;
  downloaded: string | null;
  installed: string | null;
  requests: string[];
}

export function createFakeUpdater(): FakeUpdater {
  const u: FakeUpdater = {
    fallback: false,
    version: '1.0.0',
    offer: null,
    downloadError: null,
    downloaded: null,
    installed: null,
    requests: [],
    currentVersion: async () => u.version,
    async check() {
      u.requests.push('check');
      if (u.offer instanceof DriverError) throw u.offer;
      return u.offer;
    },
    async download(offer) {
      u.requests.push('download');
      if (u.downloadError) throw u.downloadError;
      u.downloaded = offer.version;
    },
    async install() {
      if (!u.downloaded) throw new DriverError('io', 'Nothing downloaded');
      u.installed = u.downloaded;
    },
  };
  return u;
}

export type ShellCall =
  | { op: 'openFolder'; target: FolderTarget }
  | { op: 'openReleasePage'; version: string }
  | { op: 'relaunch'; args: string[] }
  | { op: 'exit'; code: number };

export interface FakeShell extends ShellDriver {
  calls: ShellCall[];
}

export function createFakeShell(): FakeShell {
  const s: FakeShell = {
    calls: [],
    openFolder: async (target) => void s.calls.push({ op: 'openFolder', target }),
    openReleasePage: async (version) => void s.calls.push({ op: 'openReleasePage', version }),
    relaunch: async (args) => void s.calls.push({ op: 'relaunch', args }),
    exit: async (code) => void s.calls.push({ op: 'exit', code }),
  };
  return s;
}
