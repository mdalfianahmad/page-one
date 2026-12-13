// The fake assistant driver (CONTRACTS.md 11.8): the stand-in for the native side in every M2 test.
import { describe, expect, test } from 'vitest';
import { createFakePlatform } from '../../src/platform/fake';
import type { AssistantRequest, AssistantStatus } from '../../src/platform/types';

describe('fake assistant driver', () => {
  test('US-100-AC2: setEnabled is recorded in enabledCalls and starts or stops listening', async () => {
    const { assistant } = createFakePlatform();
    expect(assistant.enabledCalls).toEqual([]);
    expect(assistant.listening).toBe(false);
    expect(await assistant.status()).toEqual({ listening: false, clients: 0, error: null });
    expect(await assistant.setEnabled(true)).toEqual({ listening: true, clients: 0, error: null });
    expect(assistant.listening).toBe(true);
    expect(await assistant.setEnabled(false)).toEqual({ listening: false, clients: 0, error: null });
    expect(assistant.enabledCalls).toEqual([true, false]);
  });

  test('US-100-AC2: failNextEnable reports the error in the status, not as a rejection, and stays off', async () => {
    const { assistant } = createFakePlatform();
    const seen: AssistantStatus[] = [];
    assistant.onStatus((s) => seen.push(s));
    assistant.failNextEnable('in_use', 'Another Page One is listening');
    const s = await assistant.setEnabled(true);
    expect(s).toEqual({ listening: false, clients: 0, error: { code: 'in_use', message: 'Another Page One is listening' } });
    expect(assistant.listening).toBe(false);
    expect(seen).toEqual([s]);
    // Only the next call fails.
    expect((await assistant.setEnabled(true)).listening).toBe(true);
  });

  test('US-100-AC2: call emits a request with the next id and resolves with the respond outcome', async () => {
    const { assistant } = createFakePlatform();
    const got: AssistantRequest[] = [];
    assistant.onRequest((r) => {
      got.push(r);
      void assistant.respond(r.requestId, { ok: { echo: r.tool } });
    });
    expect(await assistant.call('read_script', {})).toEqual({ ok: { echo: 'read_script' } });
    expect(await assistant.call('read_scene', { number: 2 })).toEqual({ ok: { echo: 'read_scene' } });
    expect(got.map((r) => r.requestId)).toEqual([1, 2]);
    expect(got[1]!.args).toEqual({ number: 2 });
    // An unknown id is ignored, as natively.
    await expect(assistant.respond(99, { ok: null })).resolves.toBeUndefined();
  });

  test('US-100-AC2: emitStatus reaches onStatus listeners; clientConfig gives the default config', async () => {
    const { assistant } = createFakePlatform();
    const seen: AssistantStatus[] = [];
    const stop = assistant.onStatus((s) => seen.push(s));
    assistant.emitStatus({ listening: true, clients: 2, error: null });
    stop();
    assistant.emitStatus({ listening: false, clients: 0, error: null });
    expect(seen).toEqual([{ listening: true, clients: 2, error: null }]);
    expect(await assistant.clientConfig()).toEqual({ command: '/Applications/Page One.app/Contents/MacOS/page-one', args: ['--mcp'] });
  });
});
