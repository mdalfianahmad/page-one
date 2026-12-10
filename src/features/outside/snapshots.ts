// Snapshots of each script (US-076). Not built yet.
import type { AppContext } from '../../app/types';

export function snapshotsFor(_ctx: AppContext) {
  return {
    async store(_path: string, _text: string): Promise<void> {},
    async saved(_path: string, _text: string): Promise<void> {},
  };
}
