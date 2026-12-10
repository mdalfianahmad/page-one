// Starts automatic updates at launch (US-006): a check now, on wake, and hourly; installs at quit.
import type { StartupDef } from '../app/types';
import { featureFor } from '../features/update';

const update: StartupDef = {
  name: 'update',
  start: (ctx) => featureFor(ctx).start(),
};

export default update;
