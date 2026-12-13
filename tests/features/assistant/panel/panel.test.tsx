// @vitest-environment jsdom
// The AI assistant panel (DESIGN.md "AI assistant panel"): the suggestion list and its previews.
import { act, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ASSISTANT_SETTING_DESCRIPTION, suggestionsFor } from '../../../../src/features/assistant';
import { ok, openLate, settle, state } from '../support';
import { beatId, card, cards, panel, scene, showPanel, type App } from './support';

const suggest = (app: App, tool: Parameters<typeof ok>[1], args: Record<string, string | null>) =>
  ok<{ suggestionId: string }>(app, tool, args);

describe('panel: suggestion list', () => {
  test('US-105-AC1: each suggestion shows "AI assistant", what it changes, the note, and a preview; body lines carry "+ "/"− "; text stays text', async () => {
    const app = await openLate();
    const s1 = await scene(app, 1);
    const s2 = await scene(app, 2);
    const s4 = await scene(app, 4);
    const s6 = await scene(app, 6);
    await suggest(app, 'suggest_scene_body', {
      sceneId: s4.id,
      baseHash: s4.hash,
      body: 'Glass walls. A PRODUCER (50s) reads without moving her face.\n\n<img src=x onerror=alert(1)>\n',
      note: 'Tighter <b>open</b>',
    });
    await suggest(app, 'suggest_new_scene', { afterSceneId: s2.id, baseHash: s2.hash, heading: 'EXT. BUS STOP - NIGHT', body: 'They wait.\n' });
    await suggest(app, 'suggest_new_scene', { atBeatId: await beatId(app, 3), heading: 'INT. CAB - NIGHT', body: '' });
    await suggest(app, 'suggest_scene_summary', { sceneId: s1.id, baseHash: s1.hash, summary: 'They meet at last.' });
    await suggest(app, 'suggest_beat', { title: 'Because of that', beforeBeatId: await beatId(app, 5) });
    await suggest(app, 'suggest_scene_heading', { sceneId: s6.id, baseHash: s6.hash, heading: 'INT. LAUNDROMAT - DAWN' });

    const p = await showPanel();
    expect(cards().map((c) => c.getAttribute('aria-label'))).toEqual([
      'Replace body of scene 4',
      'New scene after scene 2',
      'New scene in beat 3',
      'Summary of scene 1',
      'New beat before beat 5',
      'Heading of scene 6',
    ]);
    for (const c of cards()) expect(within(c).getByText('AI assistant')).toBeTruthy();

    // Body: a line diff, each changed line marked by a text prefix.
    const body = card('Replace body of scene 4');
    expect(within(body).getByText('Tighter <b>open</b>')).toBeTruthy();
    const diff = [...body.querySelectorAll('[data-diff]')].map((l) => [l.getAttribute('data-diff'), l.textContent]);
    expect(diff).toContainEqual(['add', '+ <img src=x onerror=alert(1)>']);
    expect(diff).toContainEqual(['del', '− MAYA']);
    expect(diff).toContainEqual(['same', '  INT. PRODUCTION OFFICE - DAY']);
    expect(diff.filter(([op]) => op !== 'same').every(([op, t]) => (op === 'add' ? t!.startsWith('+ ') : t!.startsWith('− ')))).toBe(true);
    // Plain text only: no element was made from the suggestion's or the note's markup.
    expect(p.querySelector('img')).toBeNull();
    expect(p.querySelector('b')).toBeNull();

    // Others: the before and after text, labelled.
    const summary = card('Summary of scene 1');
    expect(within(summary).getByText('Before')).toBeTruthy();
    expect(within(summary).getByText('After')).toBeTruthy();
    expect(within(summary).getByText('Maya waits with the pages. Dev turns up late and soaked, carrying a bag that clinks.')).toBeTruthy();
    expect(within(summary).getByText('They meet at last.')).toBeTruthy();
    const heading = card('Heading of scene 6');
    expect(within(heading).getByText('INT. LAUNDROMAT - NIGHT')).toBeTruthy();
    expect(within(heading).getByText('INT. LAUNDROMAT - DAWN')).toBeTruthy();
    expect(within(card('New beat before beat 5')).getByText('Because of that')).toBeTruthy();
    expect(within(card('New scene after scene 2')).getByText(/EXT\. BUS STOP - NIGHT/)).toBeTruthy();
  });

  test('US-106-AC2: a stale suggestion shows a "Stale" chip and "Stale: the script changed here", its Accept is disabled, and Reject works', async () => {
    const app = await openLate();
    const s3 = await scene(app, 3);
    await suggest(app, 'suggest_scene_heading', { sceneId: s3.id, baseHash: s3.hash, heading: 'INT. NIGHT BUS - 3 AM' });
    await showPanel();
    const c = () => card('Heading of scene 3');
    expect(within(c()).getByRole('button', { name: 'Accept' })).toHaveProperty('disabled', false);
    expect(within(c()).queryByText('Stale: the script changed here')).toBeNull();
    // The writer changes scene 3's heading: the suggestion's anchor text differs now.
    await act(async () => {
      const ed = (await import('../../../../src/features/editor')).activeEditor()!;
      const v = ed.view;
      let pos = -1;
      v.state.doc.forEach((node, off) => {
        if (pos < 0 && node.attrs.id === s3.id) pos = off + 1;
      });
      v.dispatch(v.state.tr.insertText('X', pos));
    });
    await settle();
    expect(within(c()).getByText('Stale')).toBeTruthy();
    expect(within(c()).getByText('Stale: the script changed here')).toBeTruthy();
    expect(within(c()).getByRole('button', { name: 'Accept' })).toHaveProperty('disabled', true);
    const before = state(app);
    await act(async () => within(c()).getByRole('button', { name: 'Reject' }).click());
    await settle();
    expect(cards()).toEqual([]);
    expect(suggestionsFor(app.ctx).items()).toEqual([]);
    expect(state(app)).toEqual(before);
  });
});

test('US-105-AC9: directly under the SUGGESTIONS label the panel always shows the memory sentence, with or without suggestions', async () => {
  const app = await openLate();
  await showPanel();
  const label = () => within(panel()).getByRole('heading', { name: /^Suggestions \(\d+\)$/ });
  const sentence = () => label().closest('.section-head')!.nextElementSibling!;
  expect(label().textContent).toBe('Suggestions (0)');
  expect(sentence().textContent).toBe('Suggestions are kept until you quit or open another script.');
  expect(within(panel()).getByText('No suggestions. Ask your assistant to suggest an edit.')).toBeTruthy();
  await suggest(app, 'suggest_beat', { title: 'Because of that' });
  await settle();
  expect(label().textContent).toBe('Suggestions (1)');
  expect(sentence().textContent).toBe('Suggestions are kept until you quit or open another script.');
  expect(cards()).toHaveLength(1);
});

describe('panel: connection', () => {
  const sw = () => within(panel()).getByRole('switch', { name: 'Allow AI assistants' });
  const stateText = () => panel().querySelector('[data-testid="assistant-state"]')?.textContent;
  const click = async (el: HTMLElement) => {
    await act(async () => el.click());
    await settle();
  };

  test('US-100-AC4: the panel shows the setting as a switch and the state "Off", "Listening", "Listening, <n> connected", "Not listening: <error>"', async () => {
    const app = await openLate({ enabled: false });
    await showPanel();
    expect(sw().getAttribute('aria-checked')).toBe('false');
    expect(stateText()).toBe('Off');

    await click(sw());
    expect(app.ctx.settings.get('assistant.enabled')).toBe(true);
    expect(app.platform.assistant.enabledCalls).toEqual([true]);
    expect(sw().getAttribute('aria-checked')).toBe('true');
    expect(stateText()).toBe('Listening');

    await act(async () => app.platform.assistant.emitStatus({ listening: true, clients: 1, error: null }));
    expect(stateText()).toBe('Listening, 1 connected');
    await act(async () => app.platform.assistant.emitStatus({ listening: true, clients: 3, error: null }));
    expect(stateText()).toBe('Listening, 3 connected');

    await click(sw());
    expect(app.ctx.settings.get('assistant.enabled')).toBe(false);
    expect(app.platform.assistant.enabledCalls).toEqual([true, false]);
    expect(stateText()).toBe('Off');

    // The native side fails to start: the error text is shown and nothing listens.
    app.platform.assistant.failNextEnable('in_use', 'Another Page One is already listening for AI assistants.');
    await click(sw());
    expect(app.platform.assistant.listening).toBe(false);
    expect(sw().getAttribute('aria-checked')).toBe('true');
    expect(stateText()).toBe('Not listening: Another Page One is already listening for AI assistants.');
  });

  test('US-100-AC8: ASSISTANT_SETTING_DESCRIPTION is shown as plain text directly under the switch, on or off, and describes the switch', async () => {
    await openLate({ enabled: false });
    await showPanel();
    for (const _ of [0, 1]) {
      const ids = (sw().getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
      expect(ids.length).toBe(1);
      const desc = document.getElementById(ids[0]!)!;
      expect(desc.textContent).toBe(ASSISTANT_SETTING_DESCRIPTION);
      expect(desc.children.length).toBe(0); // plain text, no markup
      // Directly under the switch: the element right after the switch's row.
      expect(sw().closest('.assistant-switch')!.nextElementSibling).toBe(desc);
      await click(sw()); // and again with the switch on
    }
    expect(sw().getAttribute('aria-checked')).toBe('false');
  });
});
