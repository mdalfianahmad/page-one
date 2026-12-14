// Marks the page with the operating system (`data-os` on the root), for styles that differ by platform:
// on macOS the top bar leaves room for the window buttons (US-099-AC6).
import type { StartupDef } from '../app/types';

const os: StartupDef = {
  name: 'os',
  async start(ctx) {
    document.documentElement.dataset.os = await ctx.platform.window.os();
  },
};

export default os;
