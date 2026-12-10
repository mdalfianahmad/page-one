// Outside changes: the snapshots folder of the open script, and the format guide for AI tools.
import type { CommandDef } from '../app/types';
import { filesFor } from '../features/files/controller';
import { saveFormatGuide } from '../features/outside/guide';

const outsideCommands: CommandDef[] = [
  {
    id: 'outside.open-snapshots',
    label: 'Open snapshots folder',
    menu: 'file',
    order: 60,
    enabled: (ctx) => filesFor(ctx).state().path !== null,
    run(ctx) {
      const scriptPath = filesFor(ctx).state().path;
      if (scriptPath) return ctx.platform.shell.openFolder({ area: 'snapshots', scriptPath });
    },
  },
  {
    id: 'outside.save-format-guide',
    label: 'Save format guide next to script',
    menu: 'file',
    order: 61,
    enabled: (ctx) => filesFor(ctx).state().path !== null,
    run(ctx) {
      const scriptPath = filesFor(ctx).state().path;
      if (scriptPath) return saveFormatGuide(ctx, scriptPath);
    },
  },
];

export default outsideCommands;
