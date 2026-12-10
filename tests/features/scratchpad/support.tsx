// Shared setup for the scratchpad tests: the real App on the fake drivers, with a script open.
import { act, fireEvent, screen } from '@testing-library/react';
import { SAVE_DEBOUNCE_MS } from '../../../src/core/constants';
import { filesFor } from '../../../src/features/files/controller';
import { createFakePlatform, type FakePlatform } from '../../../src/platform/fake';
import { advance, launch, settle } from '../files/support';

export const PATH = '/w/Notes.fountain';
export const SCRIPT = 'INT. DINER - NIGHT\n\nMaya waits.\n';

export async function openScript(text: string, platform: FakePlatform = createFakePlatform()) {
  if (text !== '') platform.fs.putScript(PATH, text);
  const app = await launch({ platform });
  await act(async () => filesFor(app.ctx).openPath(PATH));
  await settle();
  return app;
}

export const pad = () => screen.getByRole('textbox', { name: 'Scratchpad' }) as HTMLTextAreaElement;

/** Replaces the scratchpad text as typing does, then lets the save land. */
export async function typeNotes(p: FakePlatform, text: string): Promise<void> {
  await act(async () => void fireEvent.change(pad(), { target: { value: text } }));
  await advance(p, SAVE_DEBOUNCE_MS + 10);
}
