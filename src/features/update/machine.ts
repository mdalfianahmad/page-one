// The automatic update state machine (US-006, US-008, US-009). Everything goes through the drivers:
// `updater` for the network, `clock` for time, `fs.appData` for the stored state, `log` for causes.
// Nothing here installs or relaunches on a timer or a check result: only "Restart now" or the quit sequence does.
import { UPDATE_INTERVAL_MS, UPDATE_REEVALUATE_MS } from '../../core/constants';
import type { AppContext } from '../../app/types';
import { DriverError, type UpdateOffer } from '../../platform/types';
import { isNewer, parseVersion } from './version';

export const UPDATE_SETTING = 'update.automatic';
/** Last completed check (wall-clock ms) and fallback versions the writer dismissed, in the settings folder. */
export const STATE_FILE = 'update-state.json';
export const READY_TEXT = 'Update ready';
export const READY_KEY = 'update-ready';
export const AVAILABLE_KEY = 'update-available';
export const REPORT_KEY = 'update-check';

export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'downloading'; version: string }
  | { kind: 'ready'; version: string }
  | { kind: 'available'; version: string }
  | { kind: 'installing'; version: string };

export type CheckReport =
  | { kind: 'latest'; version: string }
  | { kind: 'ready'; version: string }
  | { kind: 'available'; version: string }
  | { kind: 'failed'; cause: string };

interface Stored {
  lastCheck: number | null;
  dismissed: string[];
}

export interface UpdateFeature {
  /** Launch: evaluate now, on wake (window focus), and every hour. Returns stop. */
  start(): Promise<() => void>;
  /** The 24-hour rule. Does nothing with automatic updates off. */
  evaluate(): Promise<void>;
  /** "Check for updates": checks now whatever the setting, and reports the result as a notice. */
  checkNow(): Promise<CheckReport>;
  /** "Restart now": every before-quit task, then install, then relaunch with the open script. */
  restartNow(): Promise<void>;
  state(): UpdateState;
  installedVersion(): string | null;
  /** Resolves when everything the feature started has finished. */
  idle(): Promise<void>;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function availableText(version: string): string {
  return `Page One ${version} is available. Download it from the release page.`;
}

export function createUpdateFeature(ctx: AppContext): UpdateFeature {
  const { updater, clock, log, fs, window: win, shell } = ctx.platform;
  let state: UpdateState = { kind: 'idle' };
  let installed: string | null = null;
  let stored: Stored | null = null;
  let running: Promise<CheckReport> | null = null;
  let restarting: Promise<void> | null = null;
  let announced: { version: string; id: string } | null = null;
  const pending = new Set<Promise<unknown>>();

  const track = <T>(p: Promise<T>): Promise<T> => {
    pending.add(p);
    void p.then(
      () => pending.delete(p),
      () => pending.delete(p),
    );
    return p;
  };

  async function load(): Promise<Stored> {
    if (stored) return stored;
    let next: Stored = { lastCheck: null, dismissed: [] };
    try {
      const text = await fs.appData.read('settings', STATE_FILE);
      if (text !== null) {
        const raw = JSON.parse(text) as Partial<Stored>;
        next = {
          lastCheck: typeof raw.lastCheck === 'number' && Number.isFinite(raw.lastCheck) ? raw.lastCheck : null,
          dismissed: Array.isArray(raw.dismissed) ? raw.dismissed.filter((v): v is string => typeof v === 'string') : [],
        };
      }
    } catch (e) {
      await log.event({ type: 'error', area: 'update', error: `update state unreadable: ${message(e)}` });
    }
    stored ??= next;
    return stored;
  }

  async function save(change: Partial<Stored>): Promise<void> {
    const s = { ...(await load()), ...change };
    stored = s;
    try {
      await fs.appData.write('settings', STATE_FILE, JSON.stringify(s));
    } catch (e) {
      await log.event({ type: 'error', area: 'update', error: `update state not saved: ${message(e)}` });
    }
  }

  /** Due when never checked, 24 hours have passed, or the stored time is in the future. */
  const due = (now: number, last: number | null) => last === null || last > now || now - last >= UPDATE_INTERVAL_MS;

  async function currentVersion(): Promise<string> {
    installed = await updater.currentVersion();
    return installed;
  }

  function showReady(version: string) {
    ctx.notices.show({
      key: READY_KEY,
      text: READY_TEXT,
      tone: 'info',
      action: { label: 'Restart now', run: () => void feature.restartNow() },
    });
    void version;
  }

  async function announce(version: string, force: boolean) {
    const s = await load();
    if (!force && s.dismissed.includes(version)) return;
    const id = ctx.notices.show({
      key: AVAILABLE_KEY,
      text: availableText(version),
      tone: 'info',
      action: { label: 'Release page', run: () => void track(shell.openReleasePage(version)) },
    });
    announced = { version, id };
  }

  // A fallback notice the writer closes stays closed for that version.
  ctx.notices.subscribe(() => {
    if (!announced) return;
    const { version, id } = announced;
    if (ctx.notices.list().some((n) => n.id === id)) return;
    announced = null;
    void track(load().then((s) => (s.dismissed.includes(version) ? undefined : save({ dismissed: [...s.dismissed, version] }))));
  });

  async function pipeline(): Promise<CheckReport> {
    const before = state;
    const current = await currentVersion();
    state = { kind: 'checking' };
    let offer: UpdateOffer | null;
    try {
      offer = await updater.check();
      if (offer && !parseVersion(offer.version)) throw new DriverError('malformed', `latest.json version is not three numbers: ${offer.version}`);
    } catch (e) {
      // Not a completed check: the stored time stays, so the next evaluation checks again.
      state = before.kind === 'available' ? before : { kind: 'idle' };
      await log.event({ type: 'update_check', result: 'failed', version: null, error: message(e) });
      return { kind: 'failed', cause: message(e) };
    }
    const now = clock.wallNow();
    if (!offer || !isNewer(offer.version, current)) {
      await save({ lastCheck: now });
      state = { kind: 'idle' };
      await log.event({ type: 'update_check', result: 'latest', version: current, error: null });
      return { kind: 'latest', version: current };
    }
    const version = offer.version;
    await log.event({ type: 'update_check', result: 'available', version, error: null });
    if (updater.fallback) {
      // US-009: tell the writer; download nothing.
      await save({ lastCheck: now });
      state = { kind: 'available', version };
      return { kind: 'available', version };
    }
    state = { kind: 'downloading', version };
    try {
      await updater.download(offer);
    } catch (e) {
      // Signature failure, lost connection, or quitting: the partial or unverified download is discarded.
      const kind = e instanceof DriverError ? e.kind : 'io';
      if (kind === 'signature') await save({ lastCheck: now }); // a bad package is not fetched again every hour
      state = { kind: 'idle' };
      await log.event({ type: 'update_install', result: 'failed', version, error: message(e) });
      return { kind: 'failed', cause: message(e) };
    }
    await save({ lastCheck: now });
    state = { kind: 'ready', version };
    showReady(version);
    return { kind: 'ready', version };
  }

  function run(): Promise<CheckReport> {
    running ??= track(
      pipeline().finally(() => {
        running = null;
      }),
    );
    return running;
  }

  async function installReady(): Promise<boolean> {
    if (state.kind !== 'ready') return false;
    const version = state.version;
    state = { kind: 'installing', version };
    try {
      await updater.install();
    } catch (e) {
      state = { kind: 'idle' };
      ctx.notices.dismissKey(READY_KEY);
      await log.event({ type: 'update_install', result: 'failed', version, error: message(e) });
      ctx.notices.show({
        key: READY_KEY,
        text: `The update to ${version} could not be installed. This version keeps running.`,
        tone: 'error',
      });
      return false;
    }
    await log.event({ type: 'update_install', result: 'installed', version, error: null });
    return true;
  }

  const feature: UpdateFeature = {
    async start() {
      await currentVersion().catch(() => null);
      const stops: (() => void)[] = [];
      // US-006-AC6: the quit sequence installs a ready update after every before-quit task.
      stops.push(
        ctx.lifecycle.registerAtQuit('update', async () => {
          await installReady();
        }),
      );
      stops.push(win.onFocusChange((focused) => focused && void track(feature.evaluate())));
      stops.push(ctx.settings.subscribe(() => void track(feature.evaluate())));
      let handle = 0;
      const tick = () => {
        handle = clock.setTimer(UPDATE_REEVALUATE_MS, tick);
        void track(feature.evaluate());
      };
      handle = clock.setTimer(UPDATE_REEVALUATE_MS, tick);
      stops.push(() => clock.clearTimer(handle));
      void track(feature.evaluate());
      return () => stops.reverse().forEach((s) => s());
    },
    async evaluate() {
      if (ctx.settings.get<boolean>(UPDATE_SETTING) !== true) return;
      if (running || restarting || state.kind === 'ready' || state.kind === 'installing') return;
      const s = await load();
      if (running || !due(clock.wallNow(), s.lastCheck)) return;
      const report = await run();
      if (report.kind === 'available') await announce(report.version, false);
    },
    async checkNow() {
      if (state.kind === 'ready') {
        showReady(state.version);
        return { kind: 'ready', version: state.version };
      }
      const report = await run();
      switch (report.kind) {
        case 'latest':
          ctx.notices.show({ key: REPORT_KEY, text: `You have the latest version (${report.version})`, tone: 'info' });
          break;
        case 'available':
          await announce(report.version, true);
          break;
        case 'failed':
          ctx.notices.show({ key: REPORT_KEY, text: `Could not check for updates: ${report.cause}`, tone: 'error' });
          break;
        case 'ready':
          break;
      }
      return report;
    },
    restartNow() {
      restarting ??= track(
        (async () => {
          if (state.kind !== 'ready') return;
          for (const f of await ctx.lifecycle.runBeforeQuit()) {
            await log.event({ type: 'error', area: 'update', error: `before-quit ${f.name}: ${f.error}` });
          }
          if (!(await installReady())) return;
          const path = ctx.lifecycle.currentScriptPath();
          await shell.relaunch(path ? [path] : []);
        })().finally(() => {
          restarting = null;
        }),
      );
      return restarting;
    },
    state: () => state,
    installedVersion: () => installed,
    async idle() {
      while (pending.size > 0) await Promise.allSettled([...pending]);
    },
  };
  return feature;
}
