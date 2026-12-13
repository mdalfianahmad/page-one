// Wording of the AI assistant feature (PRD: AI assistants (MCP); CONTRACTS.md 11.8).

/** US-100-AC7: shown by the panel (M3) directly under the "Allow AI assistants" switch. */
export const ASSISTANT_SETTING_DESCRIPTION =
  'When on, any AI assistant you connect can read the whole open script, including the title page and scratchpad, without asking each time. Its edits are suggestions that change nothing until you accept them, unless "Let AI write without asking" is on.';

/** US-108-AC6: shown by the panel directly under the "Let AI write without asking" switch. */
export const ASSISTANT_DIRECT_DESCRIPTION =
  'When on, edits from a connected AI assistant change the script at once, without waiting for you to accept them. Each edit to the script is one undo step.';

/** Error messages the webview returns with its codes. They never hold script text. */
export const MESSAGES = {
  no_script: 'No script is open in Page One.',
  read_only: 'The open script is read-only in Page One, so no edits can be suggested.',
  stale_base: 'The scene changed since it was read. Read it again and use its new hash as baseHash.',
  limit_reached: 'There are already 20 suggestions waiting for the writer. Wait until some are accepted or rejected.',
  too_large: 'The suggestion text is over 64 KiB.',
  internal: 'Something went wrong in Page One.',
  save_failed: 'Page One could not save the script. It shows the reason to the writer and tries again.',
  new_script_busy: 'Page One is already waiting for the writer to name a new script.',
  changed: 'The script changed here while Page One checked the call. Read it again and retry.',
  title_page_none: 'title: give at least one of title, credit, author, source, copyright, or contact',
} as const;

export const notFound = (what: string) => `No ${what} with that id or number in the open script.`;

/** What a suggestion changes, as the panel lists it. */
export const LABELS = {
  scene_body: (scene: number) => `Replace body of scene ${scene}`,
  new_scene_after: (scene: number) => `New scene after scene ${scene}`,
  new_scene_in_beat: (beat: number) => `New scene in beat ${beat}`,
  scene_summary: (scene: number) => `Summary of scene ${scene}`,
  beat_before: (beat: number) => `New beat before beat ${beat}`,
  beat_end: () => 'New beat at the end',
  scene_heading: (scene: number) => `Heading of scene ${scene}`,
  title_page: () => 'Title page',
};

/** US-109-AC2: an empty title page field in the preview. */
export const EMPTY_FIELD = '(empty)';

/** US-105-AC5: the notice after Accept all. */
export const acceptAllText = (accepted: number, stale: number) => `${accepted} accepted, ${stale} stale`;
