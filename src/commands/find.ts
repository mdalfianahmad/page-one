// Edit menu: find in the script (US-029). Shortcuts are handled in the editor and the find field.
import type { CommandDef } from '../app/types';
import { activeFind } from '../features/find';

const findCommands: CommandDef[] = [
  { id: 'find.open', label: 'Find', menu: 'edit', order: 40, shortcut: 'Mod+F', enabled: () => activeFind() !== null, run: () => activeFind()?.open() },
  { id: 'find.next', label: 'Find next', menu: 'edit', order: 41, shortcut: 'Mod+G', enabled: () => activeFind() !== null, run: () => activeFind()?.next() },
  { id: 'find.previous', label: 'Find previous', menu: 'edit', order: 42, shortcut: 'Mod+Shift+G', enabled: () => activeFind() !== null, run: () => activeFind()?.previous() },
];

export default findCommands;
