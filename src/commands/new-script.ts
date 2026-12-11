// File menu: New script… (Mod+N), the start screen's New script flow from any view (US-010-AC1).
// The key itself is handled by src/startup/new-script-key.ts; the menu shows it.
import type { CommandDef } from '../app/types';
import { showNewScriptPanel } from '../features/files/NewScriptPanel';

const newScript: CommandDef = {
  id: 'file.new',
  label: 'New script…',
  menu: 'file',
  order: 5,
  shortcut: 'Mod+N',
  run: (ctx) => showNewScriptPanel(ctx),
};

export default newScript;
