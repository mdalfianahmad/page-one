// The fake assistant driver (CONTRACTS.md 11.8): stands in for the native MCP channel in tests.
// `call` plays a connected assistant: it emits a request and resolves with the webview's `respond`.
import type {
  AssistantClientConfig,
  AssistantDriver,
  AssistantErrorCode,
  AssistantOutcome,
  AssistantRequest,
  AssistantStatus,
  AssistantToolName,
} from '../types';

export interface FakeAssistant extends AssistantDriver {
  /** Emits a request with the next id; resolves with the outcome the webview responds with. */
  call(tool: AssistantToolName, args?: AssistantRequest['args']): Promise<AssistantOutcome>;
  /** Every `setEnabled` argument, in order. */
  enabledCalls: boolean[];
  listening: boolean;
  clients: number;
  config: AssistantClientConfig;
  /** The next `setEnabled(true)` reports this error in its status and does not start listening. */
  failNextEnable(code: AssistantErrorCode, message: string): void;
  emitStatus(s: AssistantStatus): void;
}

export function createFakeAssistant(): FakeAssistant {
  const requestCbs = new Set<(r: AssistantRequest) => void>();
  const statusCbs = new Set<(s: AssistantStatus) => void>();
  const waiting = new Map<number, (o: AssistantOutcome) => void>();
  let nextId = 1;
  let failure: { code: AssistantErrorCode; message: string } | null = null;
  let lastError: AssistantStatus['error'] = null;
  const current = (): AssistantStatus => ({ listening: a.listening, clients: a.clients, error: lastError });

  const a: FakeAssistant = {
    enabledCalls: [],
    listening: false,
    clients: 0,
    config: { command: '/Applications/Page One.app/Contents/MacOS/page-one', args: ['--mcp'] },
    async setEnabled(on) {
      a.enabledCalls.push(on);
      if (on && failure) {
        lastError = failure;
        failure = null;
        a.listening = false;
      } else {
        lastError = null;
        a.listening = on;
        if (!on) a.clients = 0;
      }
      const s = current();
      statusCbs.forEach((cb) => cb(s));
      return s;
    },
    status: async () => current(),
    clientConfig: async () => ({ command: a.config.command, args: [...a.config.args] }),
    onRequest: (cb) => (requestCbs.add(cb), () => void requestCbs.delete(cb)),
    async respond(requestId, outcome) {
      const done = waiting.get(requestId);
      waiting.delete(requestId);
      done?.(outcome); // an unknown or expired id is ignored, as natively
    },
    onStatus: (cb) => (statusCbs.add(cb), () => void statusCbs.delete(cb)),
    call(tool, args = {}) {
      const requestId = nextId++;
      return new Promise<AssistantOutcome>((resolve) => {
        waiting.set(requestId, resolve);
        requestCbs.forEach((cb) => cb({ requestId, tool, args }));
      });
    },
    failNextEnable(code, message) {
      failure = { code, message };
    },
    emitStatus(s) {
      a.listening = s.listening;
      a.clients = s.clients;
      lastError = s.error;
      statusCbs.forEach((cb) => cb(s));
    },
  };
  return a;
}
