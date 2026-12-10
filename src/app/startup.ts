// Startup registry runner and the quit sequence (CONTRACTS.md section 7).
import type { AppContext, StartupDef } from './types';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Calls every `start` in order. A failure is logged and the rest still start. Returns one function that stops them all. */
export async function runStartups(list: StartupDef[], ctx: AppContext): Promise<() => void> {
  const stops: (() => void)[] = [];
  for (const def of list) {
    try {
      const stop = await def.start(ctx);
      if (typeof stop === 'function') stops.push(stop);
    } catch (e) {
      await ctx.platform.log.event({ type: 'error', area: 'app', error: `startup ${def.name}: ${message(e)}` });
    }
  }
  return () => stops.reverse().forEach((s) => s());
}

/**
 * The single quit path: every before-quit task to completion, then every at-quit step in order, then the window closes.
 * Close requests while a quit is running join that quit.
 */
export function createQuit(ctx: AppContext): () => Promise<void> {
  let running: Promise<void> | null = null;
  return () => {
    running ??= (async () => {
      for (const f of await ctx.lifecycle.runBeforeQuit()) {
        await ctx.platform.log.event({ type: 'error', area: 'app', error: `before-quit ${f.name}: ${f.error}` });
      }
      for (const f of await ctx.lifecycle.runAtQuit()) {
        await ctx.platform.log.event({ type: 'error', area: 'app', error: `at-quit ${f.name}: ${f.error}` });
      }
      await ctx.platform.window.close();
    })();
    return running;
  };
}
