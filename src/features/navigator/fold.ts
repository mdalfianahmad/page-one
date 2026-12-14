// What is folded in the navigator (US-031-AC5..AC7). View state only, never written to the file. It lives
// outside the Navigator component so that it survives the Script view unmounting (a trip to the Outline),
// and it is keyed by the open script, so another script starts fully expanded.
export interface Folds {
  key: string | null;
  beats: ReadonlySet<string>;
  scenes: ReadonlySet<string>;
}

export interface FoldMemory {
  /** The folds for the script `key`; empty when the open script changed since the last change. */
  view(key: string | null): Folds;
  set(key: string | null, beats: ReadonlySet<string>, scenes: ReadonlySet<string>): void;
  subscribe(listener: () => void): () => void;
}

export function createFoldMemory(): FoldMemory {
  let state: Folds = { key: null, beats: new Set(), scenes: new Set() };
  const listeners = new Set<() => void>();
  return {
    view(key) {
      if (state.key !== key) state = { key, beats: new Set(), scenes: new Set() };
      return state;
    },
    set(key, beats, scenes) {
      state = { key, beats, scenes };
      for (const l of [...listeners]) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const all = new WeakMap<object, FoldMemory>();

/** One memory per owner (the app context): tests and windows never share folds. */
export function foldMemoryFor(owner: object): FoldMemory {
  let m = all.get(owner);
  if (!m) {
    m = createFoldMemory();
    all.set(owner, m);
  }
  return m;
}
