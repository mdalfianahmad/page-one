// @vitest-environment jsdom
// US-006-AC1: the "Update ready" notice appears while the writer types and does not take focus.
import { afterEach, expect, test } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NoticeRegion } from '../../../src/ui/notices/NoticeRegion';
import { launch, updateContext } from './support';

afterEach(cleanup);

test('US-006-AC1: "Update ready" is shown in the notice region without taking focus from the page', async () => {
  const ctx = await updateContext();
  ctx.platform.updater.version = '1.0.0';
  ctx.platform.updater.offer = { version: '1.0.1', notes: '' };
  render(
    <div>
      <textarea aria-label="page" />
      <NoticeRegion store={ctx.notices} />
    </div>,
  );
  const page = screen.getByLabelText('page') as HTMLTextAreaElement;
  page.focus();
  fireEvent.change(page, { target: { value: 'INT. DINER - NIGHT' } });
  expect(screen.getByTestId('notice-region').textContent).not.toContain('Update ready');
  await act(async () => void (await launch(ctx)));
  expect(screen.getByTestId('notice-region').textContent).toContain('Update ready');
  expect(screen.getByRole('button', { name: 'Restart now' })).toBeDefined();
  expect(document.activeElement).toBe(page);
  expect(page.value).toBe('INT. DINER - NIGHT');
});
