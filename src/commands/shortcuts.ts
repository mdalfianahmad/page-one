// Help menu: the keyboard shortcut list (US-092-AC3), built from the commands registry.
import type { CommandDef } from '../app/types';
import { showShortcutList } from '../features/shortcuts/ShortcutList';

const shortcutsCommand: CommandDef = {
  id: 'help.shortcuts',
  label: 'Keyboard shortcuts',
  menu: 'help',
  order: 10,
  run: (ctx) => showShortcutList(ctx),
};

export default shortcutsCommand;
