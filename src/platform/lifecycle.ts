// Before-quit tasks and the open script's path (PRD: Lifecycle).
export interface Lifecycle {
  /** Registers a task that must finish before the app quits or restarts. Returns unregister. */
  registerBeforeQuit(name: string, task: () => Promise<void>): () => void;
  /** Runs every registered task to completion. Failures are returned, never thrown. */
  runBeforeQuit(): Promise<{ name: string; error: string }[]>;
  /**
   * Registers a step that runs when the app quits, only after every before-quit task has finished
   * (for example: install a downloaded update). Steps run one at a time, in registration order. Returns unregister.
   */
  registerAtQuit(name: string, step: () => Promise<void>): () => void;
  /** Runs every at-quit step in order. Failures are returned, never thrown; a failed step does not stop the rest. */
  runAtQuit(): Promise<{ name: string; error: string }[]>;
  currentScriptPath(): string | null;
  setCurrentScriptPath(path: string | null): void;
}

export function createLifecycle(): Lifecycle {
  const tasks = new Map<symbol, { name: string; task: () => Promise<void> }>();
  const atQuit = new Map<symbol, { name: string; step: () => Promise<void> }>();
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
    registerAtQuit(name, step) {
      const key = Symbol(name);
      atQuit.set(key, { name, step });
      return () => void atQuit.delete(key);
    },
    async runAtQuit() {
      const failures: { name: string; error: string }[] = [];
      for (const { name, step } of [...atQuit.values()]) {
        try {
          await step();
        } catch (e) {
          failures.push({ name, error: String(e) });
        }
      }
      return failures;
    },
    currentScriptPath: () => scriptPath,
    setCurrentScriptPath: (p) => void (scriptPath = p),
  };
}
