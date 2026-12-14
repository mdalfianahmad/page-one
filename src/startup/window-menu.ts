// US-099: on macOS the File, Edit, View, and Help menus go in the system menu bar. If that fails, the
// in-window menu stays and the failure is logged (US-099-AC5). Startups run in file-name order: this one runs
// after `update`, which reads the installed version that Help > Version shows (a system menu's labels are fixed
// when it is set). tests/app/native-menu.test.tsx checks Help shows the version.
import { buildMenus } from '../app/menus';
import { nativeMenus, systemMenuFor } from '../app/nativeMenu';
import { commands } from '../app/registries';
import type { StartupDef } from '../app/types';

const windowMenu: StartupDef = {
  name: 'window-menu',
  async start(ctx) {
    const state = systemMenuFor(ctx);
    try {
      state.set(await ctx.platform.menu.installAppMenu(nativeMenus(buildMenus(commands()), ctx)));
    } catch (e) {
      state.set(false);
      await ctx.platform.log.event({ type: 'error', area: 'app', error: `menu bar: ${e instanceof Error ? e.message : String(e)}` });
    }
  },
};

export default windowMenu;
