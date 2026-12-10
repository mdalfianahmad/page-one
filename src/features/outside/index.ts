// Outside changes: a change another program makes to the open script's file is merged with the
// writer's unsaved edits and applied with no prompt. Driven by the files controller, one per open
// script: it reports file events, window focus, and its own saves here.
import type { AppContext } from '../../app/types';
import { read, write } from '../../core/fountain';
import { isEncodingError, type Doc } from '../../core/model';
import { createChangeDetector, merge3, recoveryFileName, sha256Hex } from '../../core/sync';
import type { ScriptEditor } from '../editor';
import { fileName } from '../files/paths';
import { applyOutside } from './apply';
import { snapshotsFor } from './snapshots';

/** What the files controller lends to the outside-change handling of one open script. */
export interface OutsideHost {
  readonly path: string;
  /** The script as it is now, unsaved edits included. */
  model(): Doc;
  editor(): ScriptEditor | null;
  /** The text the file held when the app last wrote or read it. */
  lastWritten(): string | null;
  setLastWritten(text: string): void;
  /** Takes the outside version's title page, paper, scratchpad, and line endings, and (with no editor) its blocks. */
  adopt(next: Doc): void;
  /** Asks for a save (the merged result holds edits the file does not have yet). */
  changed(): void;
  /** False once another script is open or the session closed. */
  active(): boolean;
}

export interface Outside {
  /** A watcher event for the script's path. */
  fileEvent(): void;
  /** The window came to the front: catches up on a change whose event was missed (sleep, missed event). */
  recheck(): void;
  /** The app wrote `text` to the script (snapshot policy). */
  saved(text: string): Promise<void>;
  dispose(): void;
}

const RECOVERY = false; // US-074, next story
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function createOutside(ctx: AppContext, host: OutsideHost): Outside {
  const { fs, clock, log } = ctx.platform;
  const snapshots = snapshotsFor(ctx);
  let writtenHash: { text: string; hash: string } | null = null;
  let applying: Promise<void> = Promise.resolve();

  async function lastWrittenHash(): Promise<void> {
    const t = host.lastWritten();
    if (t !== null && writtenHash?.text !== t) writtenHash = { text: t, hash: await sha256Hex(t) };
  }

  const detector = createChangeDetector({
    clock,
    async read() {
      const bytes = await fs.read(host.path).catch(async (e) => {
        await log.event({ type: 'error', area: 'watch', error: `read ${host.path}: ${message(e)}` });
        throw e;
      });
      await lastWrittenHash();
      return new TextDecoder().decode(bytes);
    },
    lastWrittenHash: () => (writtenHash && writtenHash.text === host.lastWritten() ? writtenHash.hash : null),
    hash: sha256Hex,
    apply: (text) => {
      applying = applying.then(() => apply(text)).catch(() => undefined);
    },
  });

  /** The writer's version of the script goes to `<name>.recovered-<n>.fountain` next to it. */
  async function writeRecovery(ours: string): Promise<string> {
    const name = recoveryFileName(fileName(host.path), await fs.listSiblings(host.path));
    await fs.writeSibling(host.path, name, ours);
    return name;
  }

  async function apply(theirs: string): Promise<void> {
    if (!host.active()) return;
    const base = host.lastWritten();
    if (theirs === base) return; // the app's own save
    const parsed = read(theirs);
    if (isEncodingError(parsed)) return; // never for decoded text
    const previous = base ?? write(host.model());
    if (write(host.model()) === theirs && base !== null) {
      host.setLastWritten(theirs);
      return;
    }
    // US-076-AC1: the previous version is stored before anything changes.
    try {
      await snapshots.store(host.path, previous);
    } catch (e) {
      await failed(`snapshot: ${message(e)}`);
      return;
    }
    if (!host.active()) return;
    let recovered: string | null = null;
    let recoveryName: string | null = null;
    for (;;) {
      const ours = write(host.model());
      const merged = merge3(base ?? '', ours, theirs);
      if (RECOVERY && merged.conflicts.length > 0 && ours !== recovered) {
        // US-074-AC2: the writer's version is on disk before the document changes.
        try {
          recoveryName = await writeRecovery(ours);
        } catch (e) {
          await failed(`recovery file: ${message(e)}`);
          return;
        }
        recovered = ours;
        await log.event({ type: 'merge_conflict', path: host.path, count: merged.conflicts.length });
        if (!host.active()) return;
        continue; // the writer may have typed while it was written: merge again, then apply at once
      }
      // No await from here on: the merge result is applied to exactly the text it was made from.
      const next = read(merged.text) as Doc;
      host.setLastWritten(theirs);
      host.adopt(next);
      const ed = host.editor();
      if (ed) applyOutside(ed.view, next);
      if (merged.text !== theirs) host.changed();
      break;
    }
    await log.event({ type: 'outside_change_applied', path: host.path });
    if (recoveryName) {
      ctx.notices.show({
        key: 'outside-recovered',
        text: `The file changed outside Page One where you were also editing. Its version is shown; yours is saved as ${recoveryName} next to the script.`,
      });
    }
  }

  async function failed(error: string) {
    await log.event({ type: 'error', area: 'watch', error: `outside change not applied, ${host.path}: ${error}` });
    ctx.notices.show({
      key: 'outside-failed',
      tone: 'error',
      text: `The file changed outside Page One, but the change could not be applied safely (${error}). Your version stays open.`,
    });
  }

  return {
    fileEvent: () => detector.fileEvent(),
    recheck: () => detector.fileEvent(),
    saved: (text) => snapshots.saved(host.path, text),
    dispose: () => detector.dispose(),
  };
}
