// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { commands } from '../../../src/app/registries';
import { formatShortcut, shortcutList } from '../../../src/features/shortcuts';
import { showShortcutList } from '../../../src/features/shortcuts/ShortcutList';
import { testContext } from '../../support/context';

test('US-092-AC3: the list panel shows every registered shortcut for the platform, is not modal, and Esc closes it', async () => {
  const before = document.createElement('button');
  document.body.append(before);
  before.focus();
  for (const os of ['macos', 'windows'] as const) {
    const ctx = testContext();
    ctx.platform.window.osName = os;
    await showShortcutList(ctx);
    const region = document.querySelector<HTMLElement>('[role="region"][aria-label="Keyboard shortcuts"]')!;
    expect(region).not.toBeNull();
    const rows = Array.from(region.querySelectorAll('tr')).map((tr) => [tr.querySelector('th')!.textContent, tr.querySelector('kbd')!.textContent]);
    expect(rows).toEqual(shortcutList(commands(), os).map((r) => [r.label, r.keys]));
    // Redo is bound to two keys; both are shown on its row.
    expect(rows).toContainEqual(['Redo', `${formatShortcut('Mod+Shift+Z', os)} or ${formatShortcut('Mod+Y', os)}`]);
    expect(document.querySelector('[role="dialog"], [aria-modal="true"], dialog')).toBeNull();
    expect(document.activeElement?.textContent).toBe('Close');
    region.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await Promise.resolve();
    expect(document.querySelector('[aria-label="Keyboard shortcuts"]')).toBeNull();
    expect(document.activeElement).toBe(before);
  }
});
