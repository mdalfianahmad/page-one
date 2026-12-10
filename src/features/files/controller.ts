// The open script: one per window. Holds the document, its path, and the save wiring.
// Views and commands reach it through `filesFor(ctx)`; nothing else keeps file state.
import type { AppContext } from '../../app/types';

export const RECENT_SHOWN = 10;

export interface RecentEntry {
  path: string;
  missing: boolean;
}

export interface FilesState {
  /** Null while the start screen is shown. */
  path: string | null;
}

export interface Files {
  state(): FilesState;
  subscribe(listener: () => void): () => void;
  /** The recent list as the start screen shows it: newest first, at most 10. */
  recent(): Promise<RecentEntry[]>;
}

const all = new WeakMap<AppContext, Files>();

export function filesFor(ctx: AppContext): Files {
  let files = all.get(ctx);
  if (!files) {
    files = createFiles(ctx);
    all.set(ctx, files);
  }
  return files;
}

function createFiles(ctx: AppContext): Files {
  const { fs } = ctx.platform;
  const listeners = new Set<() => void>();
  let state: FilesState = { path: null };
  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async recent() {
      const paths = (await fs.recentList()).slice(0, RECENT_SHOWN);
      return paths.map((path) => ({ path, missing: false }));
    },
  };
}
