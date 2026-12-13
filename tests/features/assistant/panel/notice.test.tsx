// @vitest-environment jsdom
// US-104-AC7: each new suggestion shows or replaces the notice "assistant-suggestions" with a Review action.
import { act, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { editor, ok, openLate, settle } from '../support';
import { panel } from './support';

const notices = (app: Awaited<ReturnType<typeof openLate>>) => app.ctx.notices.list().filter((n) => n.key === 'assistant-suggestions');

describe('US-104-AC7 notice', () => {
  test('US-104-AC7: each new suggestion shows or replaces "<n> suggestions from AI assistant" (singular for one) with Review; focus and typing stay in the editor', async () => {
    const app = await openLate();
    const dom = editor().view.dom as HTMLElement;
    dom.tabIndex = 0; // jsdom only focuses elements it knows are focusable
    dom.focus();
    expect(document.activeElement).toBe(dom);
    expect(notices(app)).toEqual([]);

    await ok(app, 'suggest_beat', { title: 'Because of that' });
    await settle();
    expect(notices(app).map((n) => [n.text, n.action?.label])).toEqual([['1 suggestion from AI assistant', 'Review']]);
    expect(screen.getByTestId('notice-region').textContent).toContain('1 suggestion from AI assistant');
    expect(document.activeElement).toBe(dom);
    // Typing continues into the editor while the notice is up.
    await act(async () => {
      const v = editor().view;
      v.dispatch(v.state.tr.insertText('Z'));
    });
    expect(document.activeElement).toBe(dom);

    await ok(app, 'suggest_beat', { title: 'Until finally' });
    await settle();
    // Replaced in place, not stacked.
    expect(notices(app).map((n) => n.text)).toEqual(['2 suggestions from AI assistant']);
    expect(document.activeElement).toBe(dom);
    expect(screen.queryByRole('region', { name: 'AI assistant' })).toBeNull();

    // Review opens the panel (a writer action: focus moves into it).
    await act(async () => within(screen.getByTestId('notice-region')).getByRole('button', { name: 'Review' }).click());
    await settle();
    expect(panel()).toBeTruthy();
    expect(panel().contains(document.activeElement)).toBe(true);
  });

  test('US-104-AC7: a refused suggestion shows no notice', async () => {
    const app = await openLate();
    const out = await app.platform.assistant.call('suggest_scene_heading', { sceneId: 'nope', baseHash: '0'.repeat(64), heading: 'INT. X - DAY' });
    await settle();
    expect('error' in out).toBe(true);
    expect(notices(app)).toEqual([]);
  });
});
