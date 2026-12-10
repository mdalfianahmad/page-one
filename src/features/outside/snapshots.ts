// Snapshots of each script (US-076): the previous version before an outside change, and one at save
// time once 10 minutes of wall-clock time have passed since the script's last snapshot. The 30
// highest sequence numbers are kept. The native side puts each script's snapshots in a folder named
// from its file name and a hash of its full path, so the full path is what is passed.
import type { AppContext } from '../../app/types';
import { snapshotDue, snapshotsToPrune } from '../../core/sync';

export interface Snapshots {
  /** Stores `text` as the script's next snapshot, then removes all but the 30 most recent. */
  store(path: string, text: string): Promise<void>;
  /** The app saved `text`: stores it when a snapshot is due. */
  saved(path: string, text: string): Promise<void>;
}

const all = new WeakMap<AppContext, Snapshots>();

export function snapshotsFor(ctx: AppContext): Snapshots {
  let s = all.get(ctx);
  if (!s) {
    s = createSnapshots(ctx);
    all.set(ctx, s);
  }
  return s;
}

function createSnapshots(ctx: AppContext): Snapshots {
  const { fs, clock, log } = ctx.platform;
  /** Wall-clock time of each script's last snapshot this run. */
  const last = new Map<string, number>();

  async function store(path: string, text: string): Promise<void> {
    const now = clock.wallNow();
    const seqs = (await fs.snapshots.list(path)).map((e) => e.seq);
    const seq = seqs.reduce((a, b) => Math.max(a, b), 0) + 1;
    await fs.snapshots.write(path, seq, text);
    last.set(path, now);
    for (const old of snapshotsToPrune([...seqs, seq])) {
      await fs.snapshots.remove(path, old).catch((e) => log.event({ type: 'error', area: 'snapshot', error: `remove ${old}: ${String(e)}` }));
    }
  }

  return {
    store,
    async saved(path, text) {
      if (!snapshotDue(last.get(path) ?? null, clock.wallNow())) return;
      await store(path, text).catch((e) =>
        log.event({ type: 'error', area: 'snapshot', error: `${path}: ${e instanceof Error ? e.message : String(e)}` }),
      );
    },
  };
}
