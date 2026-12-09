// Log scenario: edit late-shift.fountain and fail to save once, then save.
import type { LogDriver } from '../../src/platform/types';
import { DriverError } from '../../src/platform/types';

export default async function editScenario(log: LogDriver, script: string, path: string): Promise<void> {
  const edited = script.replace('INT.', 'EXT.');
  const failure = new DriverError('disk_full', 'No space left on device (os error 28)', path);
  if (edited !== script) await log.event({ type: 'save_failed', path, error: failure.message });
}
