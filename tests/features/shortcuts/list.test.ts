// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { commands } from '../../../src/app/registries';
import { formatShortcut, shortcutList } from '../../../src/features/shortcuts';

// US-092-AC3: the list is built from the commands registry, never typed by hand.

test('US-092-AC3: the shortcut list holds every registered command that has a shortcut, written for each platform', () => {
  const withKeys = commands().filter((c) => c.shortcut);
  expect(withKeys.length).toBeGreaterThan(3);
  for (const os of ['macos', 'windows'] as const) {
    const list = shortcutList(commands(), os);
    expect(list.map((r) => r.label).sort()).toEqual([...new Set(withKeys.map((c) => c.label))].sort());
    for (const row of list) {
      // One row per action: every command with that label contributes its key (Redo has two).
      const cmds = withKeys.filter((c) => c.label === row.label);
      expect(row.keys).toBe([...new Set(cmds.map((c) => formatShortcut(c.shortcut!, os)))].join(' or '));
    }
  }
  // Mod is Cmd on macOS and Ctrl on Windows (CommandDef.shortcut).
  expect(formatShortcut('Mod+Shift+F', 'macos')).toBe('⇧⌘F');
  expect(formatShortcut('Mod+Shift+F', 'windows')).toBe('Ctrl+Shift+F');
  expect(formatShortcut('Mod+S', 'macos')).toBe('⌘S');
  expect(formatShortcut('Mod+S', 'windows')).toBe('Ctrl+S');
  // A command added to the registry appears with no list edited by hand.
  const extra = { id: 'x.test', label: 'Test command', shortcut: 'Mod+Alt+K', run() {} };
  expect(shortcutList([...commands(), extra], 'windows')).toContainEqual({ label: 'Test command', keys: 'Ctrl+Alt+K', menu: null });
});
