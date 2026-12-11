// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { buildMenus } from '../../../src/app/menus';
import { commands } from '../../../src/app/registries';
import type { CommandDef } from '../../../src/app/types';
import { shortcutList } from '../../../src/features/shortcuts';
import { mkEditor } from '../editor/chrome-support';
import { model, selectText } from '../editor/support';
import { testContext } from '../../support/context';

afterEach(() => document.body.replaceChildren());

const EDITOR_KEYS = ['Bold', 'Italic', 'Underline', 'Undo', 'Redo'];

/** Presses a registry shortcut (`Mod+Shift+Z`) on the editor as the keyboard would (Mod is Ctrl in jsdom). */
function pressShortcut(view: ReturnType<typeof mkEditor>['view'], shortcut: string): boolean {
  const parts = shortcut.split('+');
  const key = parts[parts.length - 1]!;
  const shift = parts.includes('Shift');
  const ev = new KeyboardEvent('keydown', {
    key: shift ? key.toUpperCase() : key.toLowerCase(),
    ctrlKey: parts.includes('Mod'),
    shiftKey: shift,
    bubbles: true,
    cancelable: true,
  });
  return !!view.someProp('handleKeyDown', (f) => f(view, ev));
}

/** The script's text, element types and emphasis (block ids differ between editors). */
const content = (view: ReturnType<typeof mkEditor>['view']) =>
  JSON.stringify(model(view).blocks.map((b) => (b.kind === 'element' ? [b.type, b.spans] : b.kind)));

/** An editor with "one two" typed and "one" selected. */
function arranged() {
  const e = mkEditor(null);
  e.view.dispatch(e.view.state.tr.insertText('one two', 1));
  selectText(e.view, 0, 0, 3);
  return e;
}

test('US-092-AC3: Bold, Italic, Underline, Undo and Redo are registered with the keys the editor binds, so the list shows them', async () => {
  const ctx = testContext();
  const byLabel = new Map(commands().map((c) => [c.label, c] as [string, CommandDef]));
  const edit = buildMenus(commands()).find((m) => m.id === 'edit')!;
  for (const label of EDITOR_KEYS) {
    const cmd = byLabel.get(label);
    expect(cmd?.shortcut, label).toBeDefined();
    expect(edit.items.map((i) => i.label), label).toContain(label);
    for (const os of ['macos', 'windows'] as const) expect(shortcutList(commands(), os).map((r) => r.label)).toContain(label);

    // The listed key, pressed in the editor, does what the menu command does on the same script.
    const viaKey = arranged();
    if (label === 'Redo') {
      pressShortcut(viaKey.view, byLabel.get('Bold')!.shortcut!);
      pressShortcut(viaKey.view, byLabel.get('Undo')!.shortcut!);
    }
    const before = content(viaKey.view);
    expect(pressShortcut(viaKey.view, cmd!.shortcut!), label).toBe(true);
    const keyed = content(viaKey.view);
    if (label !== 'Undo') expect(keyed, label).not.toBe(before);

    const viaMenu = arranged(); // the newest editor is the active one, which menu commands act on
    if (label === 'Redo') {
      await byLabel.get('Bold')!.run(ctx);
      await byLabel.get('Undo')!.run(ctx);
    }
    expect(cmd!.enabled?.(ctx) ?? true, label).toBe(true);
    await cmd!.run(ctx);
    expect(content(viaMenu.view), label).toBe(keyed);
    document.body.replaceChildren();
  }
  // Undo after a change restores the script, by key and by menu.
  const u = arranged();
  const start = content(u.view);
  pressShortcut(u.view, byLabel.get('Bold')!.shortcut!);
  expect(content(u.view)).not.toBe(start);
  await byLabel.get('Undo')!.run(ctx);
  expect(content(u.view)).toBe(start);
});

test('US-092-AC3: every Mod key the editor binds is in the shortcut list on macOS and Windows, under the command it runs (Mod+Y included)', async () => {
  const { EDITOR_KEY_BINDINGS, EMPHASIS: E } = await import('../../../src/features/editor/commands');
  const { redoScript, undoScript } = await import('../../../src/features/editor/history');
  const { formatShortcut } = await import('../../../src/features/shortcuts');
  const labelOf = new Map<unknown, string>([
    [undoScript, 'Undo'],
    [redoScript, 'Redo'],
    [E.bold, 'Bold'],
    [E.italic, 'Italic'],
    [E.underline, 'Underline'],
  ]);
  const modKeys = Object.entries(EDITOR_KEY_BINDINGS).filter(([k]) => k.startsWith('Mod-'));
  expect(modKeys.map(([k]) => k)).toContain('Mod-y');
  for (const os of ['macos', 'windows'] as const) {
    const list = shortcutList(commands(), os);
    for (const [binding, cmd] of modKeys) {
      const label = labelOf.get(cmd)!;
      expect(label, binding).toBeDefined();
      const parts = binding.split('-');
      const shortcut = [...parts.slice(0, -1), parts[parts.length - 1]!.toUpperCase()].join('+');
      const keys = formatShortcut(shortcut, os);
      const row = list.find((r) => r.label === label);
      expect(row?.keys.split(' or '), `${os} ${binding}`).toContain(keys);
    }
  }
  // The listed alternative really redoes in the editor.
  const viaKey = arranged();
  const before = content(viaKey.view);
  pressShortcut(viaKey.view, 'Mod+B');
  const bolded = content(viaKey.view);
  pressShortcut(viaKey.view, 'Mod+Z');
  expect(content(viaKey.view)).toBe(before);
  expect(pressShortcut(viaKey.view, 'Mod+Y')).toBe(true);
  expect(content(viaKey.view)).toBe(bolded);
});
