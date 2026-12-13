// Wording of the AI assistant feature (PRD: AI assistants (MCP); CONTRACTS.md 11.8).

/** US-100-AC7: shown by the panel (M3) directly under the "Allow AI assistants" switch. */
export const ASSISTANT_SETTING_DESCRIPTION =
  'When on, any AI assistant you connect can read the whole open script, including the title page and scratchpad, without asking each time. It can only suggest edits; nothing changes until you accept.';

/** Error messages the webview returns with its codes. They never hold script text. */
export const MESSAGES = {
  no_script: 'No script is open in Page One.',
  read_only: 'The open script is read-only in Page One, so no edits can be suggested.',
  stale_base: 'The scene changed since it was read. Read it again and use its new hash as baseHash.',
  limit_reached: 'There are already 20 suggestions waiting for the writer. Wait until some are accepted or rejected.',
  too_large: 'The suggestion text is over 64 KiB.',
  internal: 'Something went wrong in Page One.',
} as const;

export const notFound = (what: string) => `No ${what} with that id or number in the open script.`;

/** What a suggestion changes, as the panel lists it (US-105-AC1). */
export const LABELS = {
  scene_body: (scene: number) => `Replace body of scene ${scene}`,
  new_scene_after: (scene: number) => `New scene after scene ${scene}`,
  new_scene_in_beat: (beat: number) => `New scene in beat ${beat}`,
  scene_summary: (scene: number) => `Summary of scene ${scene}`,
  beat_before: (beat: number) => `New beat before beat ${beat}`,
  beat_end: () => 'New beat at the end',
  scene_heading: (scene: number) => `Heading of scene ${scene}`,
};

/** US-105-AC5: the notice after Accept all. */
export const acceptAllText = (accepted: number, stale: number) => `${accepted} accepted, ${stale} stale`;
