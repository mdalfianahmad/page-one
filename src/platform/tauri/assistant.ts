// The real assistant driver (CONTRACTS.md 11.7, 11.8): a thin adapter over the native `assistant_*`
// commands and the `app://assistant-*` events built by M1. Not run in unit tests; the fake stands in.
import { listen } from '@tauri-apps/api/event';
import type { AssistantClientConfig, AssistantDriver, AssistantRequest, AssistantStatus } from '../types';
import { call, syncUnlisten } from './invoke';

export function createAssistant(): AssistantDriver {
  return {
    setEnabled: (enabled) => call<AssistantStatus>('assistant_set_enabled', { enabled }),
    status: () => call<AssistantStatus>('assistant_status', {}),
    clientConfig: () => call<AssistantClientConfig>('assistant_client_config', {}),
    onRequest: (cb) => syncUnlisten(listen<AssistantRequest>('app://assistant-request', (e) => cb(e.payload))),
    respond: (requestId, outcome) => call<void>('assistant_respond', { requestId, outcome }),
    onStatus: (cb) => syncUnlisten(listen<AssistantStatus>('app://assistant-status', (e) => cb(e.payload))),
  };
}
