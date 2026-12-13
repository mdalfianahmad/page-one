// @vitest-environment jsdom
// Defence in depth in the webview: requests are refused while "Allow AI assistants" is off, and a failed
// stop (setEnabled(false) rejecting) makes the webview stop answering requests at all.
import { act } from '@testing-library/react';
import { expect, test } from 'vitest';
import { handleAssistantRequest, suggestionsFor } from '../../../src/features/assistant';
import type { AssistantOutcome, AssistantRequest } from '../../../src/platform/types';
import { call, code, logText, ok, openLate, settle, state } from './support';

const TOOLS_AND_ARGS: [AssistantRequest['tool'], AssistantRequest['args']][] = [
  ['get_script_summary', {}],
  ['read_scene', { number: 1 }],
  ['read_script', {}],
  ['list_suggestions', {}],
  ['suggest_beat', { title: 'A beat while off' }],
];

test('US-100-AC2: with the setting off, every request reaching the webview is refused with disabled and nothing is read or created', async () => {
  const app = await openLate({ enabled: false });
  const store = suggestionsFor(app.ctx);
  const before = state(app);
  for (const [tool, args] of TOOLS_AND_ARGS) {
    const out = await call(app, tool, args);
    expect(code(out), tool).toBe('disabled');
    expect(JSON.stringify(out)).not.toContain('Maya');
  }
  // The handler itself refuses, whoever calls it.
  const direct = await handleAssistantRequest(app.ctx, { requestId: 99, tool: 'read_script', args: {} });
  expect(code(direct)).toBe('disabled');
  expect(store.items()).toHaveLength(0);
  expect(state(app)).toEqual(before);
  const log = await logText(app);
  expect(log).toContain('assistant_call tool=read_script result=disabled');
});

test('US-100-AC2: a request queued before the setting is turned off is refused with disabled when its turn comes', async () => {
  const app = await openLate();
  await ok(app, 'read_script'); // on: answered
  await act(async () => app.ctx.settings.set('assistant.enabled', false));
  await settle();
  const out = await call(app, 'read_script');
  expect(code(out)).toBe('disabled');
});

test('US-100-AC2: if setEnabled(false) rejects, the webview stops answering requests and logs the failure without script text', async () => {
  const app = await openLate();
  const driver = app.platform.assistant;
  // Count live onRequest subscriptions from here on.
  let live = 0;
  const realOn = driver.onRequest.bind(driver);
  driver.onRequest = (cb) => {
    live++;
    const off = realOn(cb);
    return () => {
      live--;
      off();
    };
  };
  await ok(app, 'read_script');
  const realSet = driver.setEnabled.bind(driver);
  driver.setEnabled = async (on) => {
    if (!on) throw new Error('could not stop: endpoint busy');
    return realSet(on);
  };
  await act(async () => app.ctx.settings.set('assistant.enabled', false));
  await settle();

  // No answer comes back: the webview no longer listens for requests.
  let answered: AssistantOutcome | 'none' = 'none';
  void driver.call('read_script').then((o) => (answered = o));
  await settle();
  expect(answered).toBe('none');

  const log = await logText(app);
  expect(log).toContain('assistant_access result=failed error="could not stop: endpoint busy"');
  expect(log).not.toContain('Maya');

  // Turning it on again (and succeeding) answers requests again.
  driver.setEnabled = realSet;
  await act(async () => app.ctx.settings.set('assistant.enabled', true));
  await settle();
  expect(code(await call(app, 'read_script'))).toBe('ok');
  expect(live).toBe(1);
});

test('US-100-AC2: if setEnabled(false) returns an error status, the webview stops answering requests', async () => {
  const app = await openLate();
  const driver = app.platform.assistant;
  await ok(app, 'read_script');
  const realSet = driver.setEnabled.bind(driver);
  driver.setEnabled = async (on) => {
    const status = await realSet(on);
    return on ? status : { ...status, error: { code: 'busy', message: 'could not stop' } };
  };
  await act(async () => app.ctx.settings.set('assistant.enabled', false));
  await settle();
  let answered: AssistantOutcome | 'none' = 'none';
  void driver.call('read_script').then((o) => (answered = o));
  await settle();
  expect(answered).toBe('none');
});
