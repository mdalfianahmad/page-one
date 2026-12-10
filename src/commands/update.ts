// Help menu: "Check for updates" (US-008-AC3) and the installed version (US-008-AC4).
import type { CommandDef } from '../app/types';
import { featureFor, installedVersionLabel } from '../features/update';

const check: CommandDef = {
  id: 'help.check-for-updates',
  label: 'Check for updates',
  menu: 'help',
  order: 80,
  run: async (ctx) => void (await featureFor(ctx).checkNow()),
};

const version: CommandDef = {
  id: 'help.version',
  get label() {
    return installedVersionLabel();
  },
  menu: 'help',
  order: 90,
  run: (ctx) => {
    ctx.notices.show({ key: 'version', text: `Page One ${featureFor(ctx).installedVersion() ?? ''}`.trim() });
  },
};

export default [check, version];
