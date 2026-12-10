// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { settings as settingDefs } from '../../../src/app/registries';
import pageCommands from '../../../src/commands/pages';
import { read } from '../../../src/core/fountain';
import { isEncodingError, type Doc } from '../../../src/core/model';
import { filesFor } from '../../../src/features/files/controller';
import { activePages } from '../../../src/features/pages';
import { createFakePlatform } from '../../../src/platform/fake';
import type { AppContext } from '../../../src/app/types';
import { SAVE_MAX_WAIT_MS } from '../../../src/core/constants';
import { advance, launch, settle } from '../files/support';
import { actionsText } from './support';

afterEach(cleanup);

const PATH = '/w/Long.fountain';
const command = (id: string) => {
  const c = pageCommands.find((x) => x.id === id);
  if (!c) throw new Error(`no command ${id}`);
  return c;
};
const run = async (ctx: AppContext, id: string) => {
  await act(async () => command(id).run(ctx));
  await settle();
};
const pages = () => {
  const p = activePages();
  if (!p) throw new Error('no pages on screen');
  return p;
};
/** Every body line of the laid-out script in order, with its page left out. */
const bodyLines = () => pages().pagination().result.pages.flatMap((p) => p.lines.filter((l) => l.kind !== 'blank').map((l) => `${l.kind}|${l.col}|${l.text}`));
const pageSizes = () => pages().pagination().result.pages.map((p) => p.lines.length);
const markers = () => [...document.querySelectorAll<HTMLElement>('.page-break')].map((m) => m.dataset.page);

async function openScript(text: string, platform = createFakePlatform()) {
  platform.fs.putScript(PATH, text);
  const app = await launch({ platform });
  await act(async () => filesFor(app.ctx).openPath(PATH));
  await settle();
  return app;
}

test('US-043-AC1: changing paper size changes lines per page and leaves every line break unchanged', async () => {
  // Mixed elements, so that line breaks at every column width are compared.
  const long = 'The lights of the diner flicker over the counter while the rain keeps on falling outside';
  const scene = `INT. DINER - NIGHT\n\n${long}.\n\nMAYA\n(quietly)\n${long}, she says.\n\n`;
  const app = await openScript(scene.repeat(24));
  expect(pages().paper()).toBe('letter');
  expect(screen.getByTestId('paper-status').textContent).toBe('US Letter');
  const letterLines = bodyLines();
  const letterSizes = pageSizes();
  expect(Math.max(...letterSizes)).toBeLessThanOrEqual(52);

  await run(app.ctx, 'pages.paper-a4');
  expect(pages().paper()).toBe('a4');
  expect(screen.getByTestId('paper-status').textContent).toBe('A4');
  const a4Sizes = pageSizes();
  expect(Math.max(...a4Sizes)).toBeGreaterThan(52);
  expect(Math.max(...a4Sizes)).toBeLessThanOrEqual(56);
  expect(a4Sizes.length).toBeLessThan(letterSizes.length);
  expect(markers().length).toBe(a4Sizes.length - 1);
  // Same lines, same breaks within them, only spread over fewer, longer pages. (MORE)/(CONT'D) depend on where pages end.
  const plain = (ls: string[]) => ls.filter((l) => !l.startsWith('more|') && !l.startsWith('contd|'));
  expect(plain(bodyLines())).toEqual(plain(letterLines));

  await run(app.ctx, 'pages.paper-letter');
  expect(pageSizes()).toEqual(letterSizes);
  expect(bodyLines()).toEqual(letterLines);
});

test('US-043-AC2: the paper size is saved in the script file and restored on open', async () => {
  const app = await openScript(actionsText(80));
  expect(pageSizes()).toEqual([51, 51, 51, 3]);
  await run(app.ctx, 'pages.paper-a4');
  await advance(app.platform, SAVE_MAX_WAIT_MS);
  const saved = read(app.platform.fs.textOf(PATH)!) as Doc;
  expect(isEncodingError(saved)).toBe(false);
  expect(saved.paper).toBe('a4');
  expect(app.platform.fs.textOf(PATH)).toContain('paper: a4');

  // Close this window, then open the same file in a new one.
  cleanup();
  const next = await launch({ platform: app.platform });
  await act(async () => filesFor(next.ctx).openPath(PATH));
  await settle();
  expect(pages().paper()).toBe('a4');
  expect(screen.getByTestId('paper-status').textContent).toBe('A4');
  expect(pageSizes()).toEqual([55, 55, 47]);
});

test('US-043-AC3: the default paper size is a setting, US Letter unless changed', () => {
  const def = settingDefs().find((s) => s.key === 'paper.default');
  expect(def?.default).toBe('letter');
  expect(def?.validate('a4')).toBe(true);
  expect(def?.validate('legal')).toBe(false);
});

test('US-043-AC3: a new script uses the default paper size from settings', async () => {
  const app = await launch();
  await act(async () => app.ctx.settings.set('paper.default', 'a4'));
  app.platform.dialog.answers.push('/w/New.fountain');
  fireEvent.click(screen.getByRole('button', { name: 'New script' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Choose name and folder' })));
  await settle();
  expect(pages().paper()).toBe('a4');
  expect(screen.getByTestId('paper-status').textContent).toBe('A4');
  await act(async () => app.ctx.settings.set('paper.default', 'letter'));
  await settle();
  // Changing the default later is a choice for new scripts; a script never chosen otherwise follows it.
  expect(pages().paper()).toBe('letter');
});
