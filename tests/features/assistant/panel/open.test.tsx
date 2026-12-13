// @vitest-environment jsdom
// US-105-AC6: the panel opens from View > AI assistant and from the notice's Review; it is not modal and
// never takes focus when a suggestion arrives. (Keyboard reach, visible focus, and 1024×640 are in the e2e.)
import { act, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { commands } from '../../../../src/app/registries';
import { editor, ok, openLate, settle } from '../support';
import { cards, panel } from './support';

const clickMenu = async (menu: string, item: string) => {
  const nav = screen.getByRole('navigation', { name: 'Menus' });
  await act(async () => within(nav).getByRole('button', { name: menu }).click());
  await act(async () => within(nav).getByRole('button', { name: item }).click());
  await settle();
};

describe('US-105-AC6 opening the panel', () => {
  test('US-105-AC6: View > "AI assistant" opens the panel and moves focus into it; it is not modal; Esc closes it and focus goes back', async () => {
    const cmd = commands().find((c) => c.id === 'view.assistant');
    expect(cmd).toMatchObject({ label: 'AI assistant', menu: 'view' });
    expect(cmd?.shortcut).toBeUndefined();
    const app = await openLate();
    const dom = editor().view.dom as HTMLElement;
    dom.tabIndex = 0;
    expect(screen.queryByRole('region', { name: 'AI assistant' })).toBeNull();

    await clickMenu('View', 'AI assistant');
    expect(panel().contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.textContent).toBe('Close');
    // Not modal: no modal role or attribute, and the rest of the window stays usable.
    expect(document.querySelector('[aria-modal], [role="dialog"], [role="alertdialog"], dialog')).toBeNull();
    expect(document.querySelector('[inert]')).toBeNull();
    dom.focus();
    expect(document.activeElement).toBe(dom);

    // Run from the editor (as a menu accelerator would): focus moves in; Esc closes; focus goes back.
    await act(async () => void cmd!.run(app.ctx));
    await settle();
    expect(document.activeElement?.textContent).toBe('Close');
    await act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await settle();
    expect(screen.queryByRole('region', { name: 'AI assistant' })).toBeNull();
    expect(document.activeElement).toBe(dom);
  });

  test('US-105-AC6: with the panel open, a suggestion arriving does not take focus; the notice Review action also opens it', async () => {
    const app = await openLate();
    const dom = editor().view.dom as HTMLElement;
    dom.tabIndex = 0;
    await clickMenu('View', 'AI assistant');
    dom.focus();
    expect(document.activeElement).toBe(dom);
    await ok(app, 'suggest_beat', { title: 'Because of that' });
    await settle();
    expect(cards()).toHaveLength(1);
    expect(document.activeElement).toBe(dom);

    await act(async () => within(panel()).getByRole('button', { name: 'Close' }).click());
    await settle();
    expect(screen.queryByRole('region', { name: 'AI assistant' })).toBeNull();
    await ok(app, 'suggest_beat', { title: 'Until finally' });
    await settle();
    expect(document.activeElement).toBe(dom);
    await act(async () => within(screen.getByTestId('notice-region')).getByRole('button', { name: 'Review' }).click());
    await settle();
    expect(cards()).toHaveLength(2);
    expect(panel().contains(document.activeElement)).toBe(true);
  });

  test('US-105-AC6: every control in the panel is a native control in the tab order (no tabindex -1, none hidden from the keyboard)', async () => {
    const app = await openLate();
    await ok(app, 'suggest_beat', { title: 'Because of that' });
    await clickMenu('View', 'AI assistant');
    const controls = [...panel().querySelectorAll<HTMLElement>('button, textarea, input, a, [role="switch"]')];
    expect(controls.length).toBeGreaterThanOrEqual(8); // close, switch, 2 snippets + 2 copy, accept all, accept, reject
    for (const c of controls) expect(c.tabIndex).toBe(0);
  });
});
