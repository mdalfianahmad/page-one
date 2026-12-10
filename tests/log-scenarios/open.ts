// Log scenario: open late-shift.fountain. Later sessions that implement opening replace the body
// with the real open path; the log assertion in tests/platform/log.test.ts stays the same.
import type { LogDriver } from '../../src/platform/types';

export default async function openScenario(log: LogDriver, script: string, path: string): Promise<void> {
  const notes = script.split('\n').filter((l) => l.startsWith('[[') && !l.startsWith('[[beat') && !l.startsWith('[[storyline')).length;
  await log.event({ type: 'script_opened', path, count: notes });
}
