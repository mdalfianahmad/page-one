// The update feature (PRD: Distribution and updates). One instance per app context.
import type { AppContext } from '../../app/types';
import { createUpdateFeature, type UpdateFeature } from './machine';

export * from './machine';
export { isNewer, parseVersion } from './version';

const instances = new WeakMap<AppContext, UpdateFeature>();
let lastKnownVersion: string | null = null;

export function featureFor(ctx: AppContext): UpdateFeature {
  let f = instances.get(ctx);
  if (!f) {
    const created = createUpdateFeature(ctx);
    const start = created.start;
    created.start = async () => {
      const stop = await start();
      lastKnownVersion = created.installedVersion();
      return stop;
    };
    f = created;
    instances.set(ctx, f);
  }
  return f;
}

/** The installed version, read from the updater driver at launch; shown in the Help menu (US-008-AC4). */
export const installedVersionLabel = () => (lastKnownVersion ? `Version ${lastKnownVersion}` : 'Version');
