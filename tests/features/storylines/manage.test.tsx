// @vitest-environment jsdom
// US-058: create, rename, and delete storylines.
import { cleanup, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { click, commit, openOutline } from '../outline/support';
import { saved } from '../outline-moves/support';
import { create, label, listed, panel } from './support';

afterEach(cleanup);

test('US-058-AC1: a storyline can be created, renamed, and deleted', async () => {
  const app = await openOutline();
  expect(listed()).toEqual(['The bag', 'The rewrite']);
  // Created by naming it on a scene: listed in order of first appearance in the file.
  await create(3, 'Cold open');
  expect(label(3)).toContain('Cold open');
  expect(listed()).toEqual(['The bag', 'Cold open', 'The rewrite']);
  expect(await saved(app)).toContain('INT. NIGHT BUS - LATER\n\n[[storyline: Cold open]]\n\n');
  // Renamed in the Storylines panel.
  await commit(within(panel()).getByRole('textbox', { name: 'Storyline The rewrite name' }), 'The script');
  expect(listed()).toEqual(['The bag', 'Cold open', 'The script']);
  expect(label(4)).toContain('The script');
  // Deleted in the Storylines panel.
  await click(within(panel()).getByRole('button', { name: 'Delete storyline Cold open' }));
  expect(listed()).toEqual(['The bag', 'The script']);
  expect(label(3)).toContain('No storyline');
  const text = await saved(app);
  expect(text).not.toContain('Cold open');
  expect(text).not.toContain('The rewrite');
  expect(text).toContain('[[storyline: The script]]');
});
