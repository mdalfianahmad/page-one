// Wording of the AI assistant panel (DESIGN.md "AI assistant panel"; PRD US-100, US-104, US-105, US-106).
export const PANEL_TEXT = {
  title: 'AI assistant',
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
  suggestions: (n: number) => `Suggestions (${n})`,
  empty: 'No suggestions. Ask your assistant to suggest an edit.',
} as const;
