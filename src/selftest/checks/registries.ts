import type { CheckDef } from '../../app/types';
import { commands, settings, views } from '../../app/registries';

/** The registries were collected from their folders in this build. */
const registriesCheck: CheckDef = {
  name: 'registries',
  run() {
    const counts = { commands: commands().length, settings: settings().length, views: views().length };
    if (counts.commands < 1) throw new Error('No commands registered');
    if (counts.views < 1) throw new Error('No views registered');
    return JSON.stringify(counts);
  },
};

export default registriesCheck;
