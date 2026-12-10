// @vitest-environment jsdom
// US-058-AC2: a scene has zero or one storyline, saved as a note under its heading.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { derived, openOutline } from '../outline/support';
import { saved } from '../outline-moves/support';
import { choose, label, picker } from './support';

afterEach(cleanup);

test('US-058-AC2: a scene has zero or one storyline, saved as [[storyline: Name]] under its heading', async () => {
  const app = await openOutline();
  expect(label(3)).toContain('No storyline');
  expect(picker(1).value).not.toBe('');
  await choose(3, 'The rewrite');
  expect(label(3)).toContain('The rewrite');
  // One storyline at a time: choosing another replaces it.
  await choose(1, 'The rewrite');
  await choose(2, 'No storyline');
  const text = await saved(app);
  expect(text).toContain('INT. NIGHT BUS - LATER\n\n[[storyline: The rewrite]]\n\n');
  expect(text).toContain('INT. LAUNDROMAT - NIGHT\n\n= Maya waits with the pages. Dev turns up late and soaked, carrying a bag that clinks.\n\n[[storyline: The rewrite]]\n\n');
  expect(text).toContain('EXT. LAUNDROMAT - CONTINUOUS\n\n= The van is gone. They have forty minutes and no ride.\n\nRain on');
  expect(derived(text).scenes.map((s) => s.storyline)).toEqual(['The rewrite', null, 'The rewrite', 'The rewrite', null, 'The bag']);
});
