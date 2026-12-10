// Log scenario: an outside change conflicts with an unsaved edit in late-shift.fountain.
import type { LogDriver } from '../../src/platform/types';

export default async function conflictScenario(log: LogDriver, script: string, path: string): Promise<void> {
  const paragraphs = script.split(/\n\s*\n/);
  const conflicts = paragraphs.slice(0, 2);
  await log.event({ type: 'merge_conflict', path, count: conflicts.length });
  await log.event({ type: 'outside_change_applied', path });
}
