// @vitest-environment jsdom
// US-058-AC6: a storyline name written by an AI tool appears in the list.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { late, openOutline, PATH } from '../outline/support';
import { outsideWrite } from '../outside/support';
import { label, listed } from './support';

afterEach(cleanup);

// An AI tool tags scene 3 with a storyline the app has never seen, in its own spelling of the note.
const edited = late.replace('INT. NIGHT BUS - LATER\n\n', 'INT. NIGHT BUS - LATER\n\n[[Storyline:  Night shift ]]\n\n');

test('US-058-AC6: a storyline name written by an AI tool that the app has not seen before appears in the list on reload', async () => {
  // Written while the script is open: the app re-reads the file.
  let app = await openOutline();
  expect(listed()).toEqual(['The bag', 'The rewrite']);
  await outsideWrite(app as never, edited, PATH);
  expect(listed()).toEqual(['The bag', 'Night shift', 'The rewrite']);
  expect(label(3)).toContain('Night shift');
  cleanup();
  // Written while the app was closed: the script is opened again.
  app = await openOutline(edited);
  expect(listed()).toEqual(['The bag', 'Night shift', 'The rewrite']);
  expect(label(3)).toContain('Night shift');
});
