// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { ASSISTANT_SETTING_DESCRIPTION } from '../../../src/features/assistant';
import { LATE, ok, openLate } from './support';

test('US-100-AC7: the setting description is exact, and read_script with the setting on returns the title page and scratchpad', async () => {
  expect(ASSISTANT_SETTING_DESCRIPTION).toBe(
    'When on, any AI assistant you connect can read the whole open script, including the title page and scratchpad, without asking each time. Its edits are suggestions that change nothing until you accept them, unless "Let AI write without asking" is on.',
  );
  const app = await openLate();
  expect(app.ctx.settings.get('assistant.enabled')).toBe(true);
  const out = await ok<{ text: string }>(app, 'read_script');
  // The title page and the scratchpad, as the fixture has them.
  expect(out.text).toContain('Title: The Late Shift');
  expect(out.text).toContain('Contact:\n\ttest@example.com');
  const scratch = "What's in the bag? Decide before scene 4.";
  expect(LATE).toContain(scratch);
  expect(out.text).toContain(scratch);
});
