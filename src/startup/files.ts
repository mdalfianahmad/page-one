// Launch, drop, and quit handling for files (US-011-AC1, US-070): a launch argument and a file dropped
// on the window open the script, and quitting completes the pending save first.
import type { StartupDef } from '../app/types';
import { filesFor } from '../features/files/controller';

const files: StartupDef = {
  name: 'files',
  start: (ctx) => filesFor(ctx).start(),
};

export default files;
