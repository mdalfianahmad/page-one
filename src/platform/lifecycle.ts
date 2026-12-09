// Before-quit tasks and the open script's path (PRD: Lifecycle).
export interface Lifecycle {
  /** Registers a task that must finish before the app quits or restarts. Returns unregister. */
  registerBeforeQuit(name: string, task: () => Promise<void>): () => void;
  /** Runs every registered task to completion. Failures are returned, never thrown. */
  runBeforeQuit(): Promise<{ name: string; error: string }[]>;
  currentScriptPath(): string | null;
  setCurrentScriptPath(path: string | null): void;
}

export function createLifecycle(): Lifecycle {
  const tasks = new Map<symbol, { name: string; task: () => Promise<void> }>();
  let scriptPath: string | null = null;
  return {
    registerBeforeQuit(name, task) {
      const key = Symbol(name);
      tasks.set(key, { name, task });
      return () => void tasks.delete(key);
    },
    async runBeforeQuit() {
      const results = await Promise.allSettled([...tasks.values()].map((t) => t.task()));
      const names = [...tasks.values()].map((t) => t.name);
      return results.flatMap((r, i) => (r.status === 'rejected' ? [{ name: names[i] ?? '', error: String(r.reason) }] : []));
    },
    currentScriptPath: () => scriptPath,
    setCurrentScriptPath: (p) => void (scriptPath = p),
  };
}
