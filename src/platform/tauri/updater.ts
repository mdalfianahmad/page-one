// The real updater driver (CONTRACTS.md section 4): `@tauri-apps/plugin-updater` check -> download -> install.
// The plugin verifies the download against the public key in tauri.conf.json before `download` resolves.
// Calls carry nothing but the fixed endpoint from the configuration (US-006-AC12).
import { getVersion } from '@tauri-apps/api/app';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { DriverError, type UpdateOffer, type UpdaterDriver } from '../types';
import { toDriverError } from './invoke';

export function createUpdater(fallback: boolean): UpdaterDriver {
  let pending: Update | null = null;
  const kindOf = (e: unknown, otherwise: 'network' | 'malformed') => {
    const text = e instanceof Error ? e.message : String(e);
    if (/signature/i.test(text)) return 'signature' as const;
    if (/json|parse|deserial|malformed|invalid/i.test(text)) return 'malformed' as const;
    return otherwise;
  };
  return {
    fallback,
    currentVersion: () => getVersion(),
    async check(): Promise<UpdateOffer | null> {
      let update: Update | null;
      try {
        update = await check();
      } catch (e) {
        throw toDriverError({ kind: kindOf(e, 'network'), message: e instanceof Error ? e.message : String(e) });
      }
      pending = update;
      return update ? { version: update.version, notes: update.body ?? '' } : null;
    },
    async download(offer, onProgress) {
      if (!pending || pending.version !== offer.version) throw new DriverError('cancelled', 'No checked update to download');
      let received = 0;
      let total: number | null = null;
      try {
        await pending.download((ev) => {
          if (ev.event === 'Started') total = ev.data.contentLength ?? null;
          if (ev.event === 'Progress') received += ev.data.chunkLength;
          onProgress?.(received, total);
        });
      } catch (e) {
        const kind = kindOf(e, 'network');
        throw new DriverError(kind === 'malformed' ? 'network' : kind, e instanceof Error ? e.message : String(e));
      }
    },
    async install() {
      if (!pending) throw new DriverError('cancelled', 'No downloaded update to install');
      try {
        await pending.install();
      } catch (e) {
        throw toDriverError(e);
      }
    },
  };
}
