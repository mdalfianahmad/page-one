// View menu: the AI assistant panel (US-105-AC6). No shortcut: every free key risks a clash with the
// platform or the editor, and the menu and the notice's Review action already reach it.
import type { CommandDef } from '../app/types';
import { openAssistantPanel } from '../features/assistant/panel';

const assistantCommand: CommandDef = {
  id: 'view.assistant',
  label: 'AI assistant',
  menu: 'view',
  order: 90,
  run: () => openAssistantPanel(),
};

export default assistantCommand;
