// Lets a feature ask the window to show a view, without importing the App. US-010-AC4: a new script
// opens in the Script view, whichever view New script was chosen from.
type Listener = (viewId: string) => void;

const listeners = new Set<Listener>();

export function showView(viewId: string): void {
  for (const l of [...listeners]) l(viewId);
}

/** The App listens while it is mounted. */
export function onShowView(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
