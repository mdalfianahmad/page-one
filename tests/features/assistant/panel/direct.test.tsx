// @vitest-environment jsdom
// US-108-AC6, AC7: the "Let AI write without asking" switch, the applied list, and the applied notice.
import { act, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ASSISTANT_DIRECT_DESCRIPTION } from '../../../../src/features/assistant';
import { editor, ok, openLate, settle } from '../support';
import { panel, scene, showPanel } from './support';

const DIRECT = 'assistant.writeWithoutAsking';
const applied = () => within(panel()).getByRole('list', { name: /Applied by AI assistant/ });

describe('US-108 panel', () => {
  test('US-108-AC6: a second switch under the "Allow AI assistants" description, described by its own text; it changes the setting', async () => {
    expect(ASSISTANT_DIRECT_DESCRIPTION).toBe(
      'When on, edits from a connected AI assistant change the script at once, without waiting for you to accept them. Each edit to the script is one undo step.',
    );
    const app = await openLate();
    const p = await showPanel();
    const switches = within(p).getAllByRole('switch');
    expect(switches.map((s) => s.getAttribute('aria-labelledby') && document.getElementById(s.getAttribute('aria-labelledby')!)!.textContent)).toEqual([
      'Allow AI assistants',
      'Let AI write without asking',
    ]);
    const sw = switches[1]!;
    expect(sw.getAttribute('aria-checked')).toBe('false');
    const desc = document.getElementById(sw.getAttribute('aria-describedby')!)!;
    expect(desc.textContent).toBe(ASSISTANT_DIRECT_DESCRIPTION);
    // Order in the CONNECTION section: first switch, its description, then the second switch and its description.
    const first = document.getElementById(switches[0]!.getAttribute('aria-describedby')!)!;
    expect(first.compareDocumentPosition(sw) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sw.compareDocumentPosition(desc) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await act(async () => sw.click());
    await settle();
    expect(app.ctx.settings.get(DIRECT)).toBe(true);
    expect(within(p).getAllByRole('switch')[1]!.getAttribute('aria-checked')).toBe('true');
    await act(async () => within(p).getAllByRole('switch')[1]!.click());
    await settle();
    expect(app.ctx.settings.get(DIRECT)).toBe(false);
  });

  test('US-108-AC7: each applied edit shows or replaces "<n> edits applied by AI assistant" and is listed under "Applied by AI assistant (n)"; focus stays put', async () => {
    const app = await openLate();
    await act(async () => app.ctx.settings.set(DIRECT, true));
    const dom = editor().view.dom as HTMLElement;
    dom.tabIndex = 0;
    dom.focus();
    const notices = () => app.ctx.notices.list().filter((n) => n.key === 'assistant-applied');

    const s1 = await scene(app, 1);
    await ok(app, 'suggest_scene_heading', { sceneId: s1.id, baseHash: s1.hash, heading: 'INT. LAUNDROMAT - DAWN' });
    await settle();
    expect(notices().map((n) => [n.text, n.action?.label])).toEqual([['1 edit applied by AI assistant', 'Review']]);
    expect(document.activeElement).toBe(dom);
    await ok(app, 'suggest_title_page', { author: 'Maya Example' });
    await settle();
    expect(notices().map((n) => n.text)).toEqual(['2 edits applied by AI assistant']);
    expect(document.activeElement).toBe(dom);
    expect(screen.queryByRole('region', { name: 'AI assistant' })).toBeNull();

    await act(async () => within(screen.getByTestId('notice-region')).getByRole('button', { name: 'Review' }).click());
    await settle();
    const list = applied();
    expect(list.getAttribute('aria-label')).toBe('Applied by AI assistant (2)');
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Heading of scene 1Applied by AI assistant',
      'Title pageApplied by AI assistant',
    ]);
    // No suggestion cards: nothing waits.
    expect(within(panel()).queryAllByRole('article')).toEqual([]);
  });
});
