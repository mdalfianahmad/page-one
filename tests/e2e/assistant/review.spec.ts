import { expect, test } from '@playwright/test';
import { call, openLate, openPanel, panel, scriptText } from './support';

test('US-105-AC8: a suggest_scene_body on late-shift appears in the panel; Accept changes the scene in the editor; Undo restores it; Reject on a second leaves the script unchanged', async ({ page }) => {
  await openLate(page);
  await openPanel(page);
  await panel(page).getByRole('switch', { name: 'Allow AI assistants' }).click();
  await expect(panel(page).getByTestId('assistant-state')).toHaveText('Listening');

  const s4 = (await call(page, 'read_scene', { number: 4 })).ok as { id: string; hash: string };
  const original = await scriptText(page);
  const body = 'Glass walls. The PRODUCER reads page one twice.\n\nPRODUCER\nKeep it.\n';
  const made = await call(page, 'suggest_scene_body', { sceneId: s4.id, baseHash: s4.hash, body, note: 'Shorter.' });
  expect(made.ok).toMatchObject({ status: 'pending' });

  const c = panel(page).getByRole('article', { name: 'Replace body of scene 4' });
  await expect(c).toBeVisible();
  await expect(c.getByText('Shorter.')).toBeVisible();
  await expect(c.locator('[data-diff="add"]').first()).toHaveText('+ Glass walls. The PRODUCER reads page one twice.');
  const editor = page.locator('.script-editor');
  await expect(editor).not.toContainText('The PRODUCER reads page one twice.');
  expect(await scriptText(page)).toBe(original); // nothing changed before Accept

  await c.getByRole('button', { name: 'Accept' }).click();
  await expect(panel(page).getByRole('article')).toHaveCount(0);
  await expect(editor).toContainText('The PRODUCER reads page one twice.');
  await expect(editor).not.toContainText('reads without moving her face');
  const accepted = await scriptText(page);
  expect(accepted).toContain(`INT. PRODUCTION OFFICE - DAY\n\n= The producer reads page one and stops at the line Maya keeps rewriting.\n\n[[storyline: The rewrite]]\n\n${body}`);

  // One Undo (Edit > Undo) restores the script exactly; the suggestion does not come back.
  await page.getByRole('navigation', { name: 'Menus' }).getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('navigation', { name: 'Menus' }).getByRole('button', { name: /^Undo/ }).click();
  await expect(editor).not.toContainText('The PRODUCER reads page one twice.');
  await expect(editor).toContainText('reads without moving her face');
  expect(await scriptText(page)).toBe(original);
  await expect(panel(page).getByRole('article')).toHaveCount(0);

  // A second suggestion, rejected: the script stays as it is.
  const s6 = (await call(page, 'read_scene', { number: 6 })).ok as { id: string; hash: string };
  await call(page, 'suggest_scene_heading', { sceneId: s6.id, baseHash: s6.hash, heading: 'INT. LAUNDROMAT - DAWN' });
  const second = panel(page).getByRole('article', { name: 'Heading of scene 6' });
  await expect(second).toBeVisible();
  await second.getByRole('button', { name: 'Reject' }).click();
  await expect(panel(page).getByRole('article')).toHaveCount(0);
  await expect(editor).not.toContainText('INT. LAUNDROMAT - DAWN');
  expect(await scriptText(page)).toBe(original);
  expect(((await call(page, 'list_suggestions')).ok as { suggestions: unknown[] }).suggestions).toEqual([]);
});
