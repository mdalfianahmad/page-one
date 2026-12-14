// @vitest-environment jsdom
// US-059-AC6: act breaks in the story shape strip.
import { cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { openOutline } from '../outline/support';
import { strip } from '../storyshape/support';
import { insertAct, turn } from './support';

afterEach(cleanup);

/** The strip in screen order: act dividers as `# Title`, beat groups by their name. */
const order = () =>
  [...strip().querySelectorAll<HTMLElement>('.shape-act, .shape-beat')].map((el) =>
    el.classList.contains('shape-act') ? `# ${el.querySelector('.shape-act-title')!.textContent}` : el.querySelector('.shape-beat-name')!.textContent,
  );

test('US-059-AC6: each act break is a thin divider with its title before the act\'s first beat in the strip', async () => {
  await openOutline();
  expect(strip().querySelectorAll('.shape-act')).toHaveLength(0);
  await turn(true);
  expect(strip().querySelectorAll('.shape-act')).toHaveLength(0);
  await insertAct(4, 'The middle of a long and winding second act');
  await insertAct(2, 'Opening');
  expect(order()).toEqual(['Beat 1', '# Opening', 'Beat 2', 'Beat 3', '# The middle of a long and winding second act', 'Beat 4', 'Beat 5', 'Beat 6', 'Beat 7']);
  const divider = strip().querySelector<HTMLElement>('.shape-act')!;
  expect(divider.getAttribute('role')).toBe('separator');
  expect(divider.getAttribute('aria-label')).toBe('Act: Opening');
  expect(divider.querySelector('.shape-act-line')).not.toBeNull();
});

test('US-059-AC6: an act with no beat after it is at the end of the strip', async () => {
  const { late } = await import('../outline/support');
  await openOutline(`${late.replace(/\n+$/, '')}\n\n# Coda\n`);
  expect(order().at(-1)).toBe('# Coda');
  expect(order().filter((x) => x.startsWith('#'))).toEqual(['# Coda']);
});
