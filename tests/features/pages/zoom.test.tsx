// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { settings as settingDefs } from '../../../src/app/registries';
import type { AppContext } from '../../../src/app/types';
import pageCommands from '../../../src/commands/pages';
import { filesFor } from '../../../src/features/files/controller';
import { activePages, ZOOM_LEVELS } from '../../../src/features/pages';
import { launch, settle } from '../files/support';
import { actionsText } from './support';

afterEach(cleanup);

const PATH = '/w/Long.fountain';
const run = async (ctx: AppContext, id: string) => {
  await act(async () => pageCommands.find((c) => c.id === id)!.run(ctx));
  await settle();
};
const frame = () => document.querySelector<HTMLElement>('.script-page')!;
const zoomControl = () => screen.getByRole('combobox', { name: 'Zoom' }) as HTMLSelectElement;

async function openLong() {
  const app = await launch({ before: (p) => p.fs.putScript(PATH, actionsText(80)) });
  await act(async () => filesFor(app.ctx).openPath(PATH));
  await settle();
  return app;
}

test('US-030-AC1: zoom levels are 100%, 125%, 150%, 200%, chosen from the toolbar and the View menu commands', async () => {
  expect(ZOOM_LEVELS).toEqual([100, 125, 150, 200]);
  const def = settingDefs().find((s) => s.key === 'view.zoom')!;
  expect(def.default).toBe(100);
  expect([100, 125, 150, 200].every((z) => def.validate(z))).toBe(true);
  expect(def.validate(175)).toBe(false);

  const app = await openLong();
  expect([...zoomControl().options].map((o) => o.textContent)).toEqual(['100%', '125%', '150%', '200%']);
  expect(frame().style.getPropertyValue('--zoom')).toBe('1');
  await act(async () => fireEvent.change(zoomControl(), { target: { value: '150' } }));
  await settle();
  expect(app.ctx.settings.get('view.zoom')).toBe(150);
  expect(frame().style.getPropertyValue('--zoom')).toBe('1.5');
  await run(app.ctx, 'pages.zoom-in');
  expect(frame().style.getPropertyValue('--zoom')).toBe('2');
  await run(app.ctx, 'pages.zoom-in'); // already the largest
  expect(app.ctx.settings.get('view.zoom')).toBe(200);
  await run(app.ctx, 'pages.zoom-out');
  expect(zoomControl().value).toBe('150');
  await run(app.ctx, 'pages.zoom-reset');
  expect(frame().style.getPropertyValue('--zoom')).toBe('1');
  expect(pageCommands.filter((c) => c.id.startsWith('pages.zoom')).every((c) => c.menu === 'view')).toBe(true);
});

test('US-030-AC2: zoom never changes line breaks or page breaks: it never reaches the layout', async () => {
  const app = await openLong();
  const before = activePages()!.pagination();
  const breaks = [...document.querySelectorAll<HTMLElement>('.page-break')].map((m) => m.dataset.page);
  for (const z of [125, 150, 200, 100]) {
    await act(async () => app.ctx.settings.set('view.zoom', z));
    await settle();
    // The same layout result object: zooming did not lay the script out again.
    expect(activePages()!.pagination()).toBe(before);
    expect([...document.querySelectorAll<HTMLElement>('.page-break')].map((m) => m.dataset.page)).toEqual(breaks);
  }
});
