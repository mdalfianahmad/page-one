// @vitest-environment jsdom
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { filesFor } from '../../../src/features/files/controller';
import { launch, placeAtEnd, settle, typeText } from '../files/support';
import { actionsText } from './support';

afterEach(cleanup);

const PATH = '/w/Long.fountain';
const status = () => screen.getByTestId('page-status').textContent;

async function openLong(n: number) {
  const app = await launch({ before: (p) => p.fs.putScript(PATH, actionsText(n)) });
  await act(async () => filesFor(app.ctx).openPath(PATH));
  await settle();
  return app;
}

test('US-042-AC3: the status bar shows the current page and the total pages, following the cursor', async () => {
  await openLong(80); // US Letter: 26 + 26 + 26 + 2 lines of Action
  expect(screen.getByRole('status', { name: 'Page position' })).toBeTruthy();
  placeAtEnd(0);
  await settle();
  expect(status()).toBe('Page 1 of 4');
  placeAtEnd(30);
  await settle();
  expect(status()).toBe('Page 2 of 4');
  placeAtEnd(79);
  await settle();
  expect(status()).toBe('Page 4 of 4');
});

test('US-042-AC3: the total follows typing: a new page appears in the status bar as soon as the text needs it', async () => {
  await openLong(52); // exactly two full pages
  placeAtEnd(51);
  await settle();
  expect(status()).toBe('Page 2 of 2');
  // A long Action line on the last page pushes it past 52 lines.
  await typeText(' ' + 'and then the long night goes on and on '.repeat(3));
  await settle();
  expect(status()).toBe('Page 3 of 3');
});
