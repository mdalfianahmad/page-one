// File menu: open, save now, save a copy as. New script… is in new-script.ts.
import type { CommandDef } from '../app/types';
import { filesFor } from '../features/files/controller';

const fileCommands: CommandDef[] = [
  { id: 'file.open', label: 'Open…', menu: 'file', order: 10, run: (ctx) => filesFor(ctx).openDialog() },
  {
    id: 'file.save',
    label: 'Save now',
    menu: 'file',
    order: 20,
    shortcut: 'Mod+S',
    enabled: (ctx) => filesFor(ctx).state().path !== null,
    run: async (ctx) => void (await filesFor(ctx).saveNow()),
  },
  {
    id: 'file.save-copy',
    label: 'Save a copy as…',
    menu: 'file',
    order: 30,
    enabled: (ctx) => filesFor(ctx).state().path !== null,
    run: (ctx) => filesFor(ctx).saveCopyAs(),
  },
];

export default fileCommands;
