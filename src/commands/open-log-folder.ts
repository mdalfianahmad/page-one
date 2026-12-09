import type { CommandDef } from '../app/types';

const openLogFolder: CommandDef = {
  id: 'help.open-log-folder',
  label: 'Open log folder',
  menu: 'help',
  order: 50,
  run: (ctx) => ctx.platform.shell.openFolder({ area: 'log' }),
};

export default openLogFolder;
