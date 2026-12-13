import type { AssistantStatus } from '../../../platform/types';

// Wording of the AI assistant panel (DESIGN.md "AI assistant panel"; PRD US-100, US-104, US-105, US-106).
export const PANEL_TEXT = {
  title: 'AI assistant',
  connection: 'Connection',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Copy did not work. Select the text and copy it by hand.',
  close: 'Close',
  source: 'AI assistant',
  staleChip: 'Stale',
  stale: 'Stale: the script changed here',
  before: 'Before',
  after: 'After',
  none: '(none)',
  accept: 'Accept',
  reject: 'Reject',
  acceptAll: 'Accept all',
  review: 'Review',
  /** US-104-AC7 */
  arrived: (n: number) => `${n} ${n === 1 ? 'suggestion' : 'suggestions'} from AI assistant`,
  suggestions: (n: number) => `Suggestions (${n})`,
  /** US-105-AC9 (owner): suggestions live in memory only. */
  memory: 'Suggestions are kept until you quit or open another script.',
  empty: 'No suggestions. Ask your assistant to suggest an edit.',
  /** US-108-AC7 */
  appliedNotice: (n: number) => `${n} ${n === 1 ? 'edit' : 'edits'} applied by AI assistant`,
  applied: (n: number) => `Applied by AI assistant (${n})`,
  appliedChip: 'Applied by AI assistant',
} as const;

/** US-100-AC4: "Off" while the setting is off or nothing listens; the native error when starting failed. */
export function connectionState(on: boolean, status: AssistantStatus | null): string {
  if (!on || !status) return 'Off';
  if (status.error) return `Not listening: ${status.error.message}`;
  if (!status.listening) return 'Off';
  return status.clients > 0 ? `Listening, ${status.clients} connected` : 'Listening';
}
