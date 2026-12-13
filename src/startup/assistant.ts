// AI assistants at launch (US-100-AC2, CONTRACTS.md 11.8): listening follows the "Allow AI assistants"
// setting. With it off nothing asks the native side to listen; turning it on calls setEnabled(true) once.
// Each request is answered by the handler (one at a time, in arrival order) and sent back with respond.
// If turning listening off fails, the webview stops answering requests (and logs the failure).
import type { StartupDef } from '../app/types';
import { handleAssistantRequest } from '../features/assistant/handler';
import { ASSISTANT_ENABLED_SETTING } from '../features/assistant/setting';

const assistant: StartupDef = {
  name: 'assistant',
  start(ctx) {
    const driver = ctx.platform.assistant;
    let applied = false; // listening is off at launch (11.7)
    let queue: Promise<unknown> = Promise.resolve();
    // Requests are answered only while subscribed. If stopping fails (setEnabled(false) rejects or returns an error), the
    // native side may still be listening, so the webview unsubscribes and answers nothing until a later
    // setEnabled(true) succeeds. The handler also refuses every request while the setting is off.
    let stopRequests: (() => void) | null = null;
    const subscribe = () => {
      stopRequests ??= driver.onRequest((r) => {
        void handleAssistantRequest(ctx, r).then((outcome) => driver.respond(r.requestId, outcome)).catch(() => undefined);
      });
    };
    const unsubscribe = () => {
      stopRequests?.();
      stopRequests = null;
    };
    const sync = () => {
      const want = ctx.settings.get(ASSISTANT_ENABLED_SETTING) === true;
      if (want === applied) return;
      applied = want;
      queue = queue
        .then(async () => {
          const status = await driver.setEnabled(want);
          if (want && !status.error) subscribe();
          if (!want && status.error) unsubscribe(); // stopping failed: the native side may still listen
          // US-107-AC1: started, stopped, or failed with the native side's error text.
          const error = status.error ? `${status.error.code}: ${status.error.message}` : null;
          const result = error !== null ? 'failed' : want ? 'started' : 'stopped';
          await ctx.platform.log.event({ type: 'assistant_access', result, error });
        })
        .catch((e: unknown) => {
          if (!want) unsubscribe();
          // The driver's error text only; never script text.
          return ctx.platform.log.event({ type: 'assistant_access', result: 'failed', error: e instanceof Error ? e.message : String(e) });
        });
    };
    subscribe();
    sync();
    const stopSettings = ctx.settings.subscribe(sync);
    return () => {
      stopSettings();
      unsubscribe();
    };
  },
};

export default assistant;
