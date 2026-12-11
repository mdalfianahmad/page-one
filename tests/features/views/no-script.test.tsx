// @vitest-environment jsdom
// The views in the switcher before any script is open: each shows the start screen's actions with a
// "No script open" line, and opening a script from there shows that script in the same view.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { activeEditor } from '../../../src/features/editor';
import { filesFor } from '../../../src/features/files/controller';
import { launch, settle } from '../files/support';
import { late, PATH, rows, switchTo } from '../outline/support';
import '../editor/support'; // jsdom stand-ins for the layout calls ProseMirror makes

afterEach(cleanup);

const start = () => screen.getByRole('region', { name: 'Start' });

async function openFromEmptyState(app: Awaited<ReturnType<typeof launch>>) {
  app.platform.fs.putScript(PATH, late);
  app.platform.dialog.answers.push(PATH);
  await act(async () => fireEvent.click(within(start()).getByRole('button', { name: 'Open' })));
  await settle();
}

for (const name of ['Script', 'Outline', 'Title Page'] as const) {
  test(`UI: with no script open, the ${name} view says so and offers New script and Open`, async () => {
    await launch();
    await switchTo(name);
    expect(screen.getByRole('heading', { name: 'No script open' })).toBeTruthy();
    expect(within(start()).getByRole('button', { name: 'New script' })).toBeTruthy();
    expect(within(start()).getByRole('button', { name: 'Open' })).toBeTruthy();
    // The view's own controls are not shown over an empty document.
    expect(screen.queryByText(/Beats are the plan/)).toBeNull();
    expect(screen.queryByRole('form', { name: 'Title page details' })).toBeNull();
    expect(screen.queryByRole('toolbar', { name: 'Formatting' })).toBeNull();
  });
}

test('UI: opening a script from the Outline empty state shows its beats without another click', async () => {
  const app = await launch();
  await switchTo('Outline');
  await openFromEmptyState(app);
  expect(screen.queryByRole('heading', { name: 'No script open' })).toBeNull();
  expect(rows().filter((r) => r.dataset.beat).length).toBe(7);
});

test('UI: opening a script from the Title Page empty state shows its title page', async () => {
  const app = await launch();
  await switchTo('Title Page');
  await openFromEmptyState(app);
  expect((screen.getByLabelText('Title') as HTMLInputElement).value).not.toBe('');
});

test('UI: opening a script from the Script view empty state loads it into the editor', async () => {
  const app = await launch();
  await switchTo('Script');
  await openFromEmptyState(app);
  expect(activeEditor()!.view.state.doc.textContent).toContain('LAUNDROMAT');
});

test('UI: opening another script while the Outline is shown shows the new script without another click', async () => {
  const app = await launch();
  app.platform.fs.putScript('/w/Other.fountain', 'Title: Other\n\n## Only beat\n\nINT. ROOM - DAY\n\nA line.\n');
  await switchTo('Outline');
  await openFromEmptyState(app);
  expect(rows().filter((r) => r.dataset.beat).length).toBe(7);
  await act(async () => filesFor(app.ctx).openPath('/w/Other.fountain'));
  await settle();
  expect(rows().filter((r) => r.dataset.beat).length).toBe(1);
});
