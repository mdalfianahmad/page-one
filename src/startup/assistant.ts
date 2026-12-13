// AI assistants at launch (US-100-AC2, CONTRACTS.md 11.8): listening follows the "Allow AI assistants"
// setting. With it off nothing asks the native side to listen; turning it on calls setEnabled(true) once.
// Each request is answered by the handler (one at a time, in arrival order) and sent back with respond.
import type { StartupDef } from '../app/types';
import { handleAssistantRequest } from '../features/assistant/handler';
import { ASSISTANT_ENABLED_SETTING } from '../features/assistant/setting';

const assistant: StartupDef = {
  name: 'assistant',
  start(ctx) {
    const driver = ctx.platform.assistant;
    let applied = false; // listening is off at launch (11.7)
    let queue: Promise<unknown> = Promise.resolve();
    const sync = () => {
      const want = ctx.settings.get(ASSISTANT_ENABLED_SETTING) === true;
      if (want === applied) return;
      applied = want;
      queue = queue.then(() => driver.setEnabled(want)).catch(() => undefined);
    };
    sync();
    const stopSettings = ctx.settings.subscribe(sync);
    const stopRequests = driver.onRequest((r) => {
      void handleAssistantRequest(ctx, r).then((outcome) => driver.respond(r.requestId, outcome)).catch(() => undefined);
    });
    return () => {
      stopSettings();
      stopRequests();
    };
  },
};

export default assistant;
