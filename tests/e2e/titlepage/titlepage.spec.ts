import { expect, test } from '@playwright/test';
import { read } from '../../../src/core/fountain';
import type { Doc } from '../../../src/core/model';
import { BODY, field, openTitle, preview, savedText } from './support';

// The Title Page view (US-060) on the production build with fake drivers. Appearance is the owner's.

const titleOf = (text: string) => (read(text) as Doc).titlePage;

const FILE = [
  'Title: THE LATE SHIFT',
  'Credit: Written by',
  'Author: Ana Reyes',
  'Source: a story by J. Doe',
  'Copyright: (c) Ana Reyes',
  'Contact: ana@example.com',
  '',
  BODY,
].join('\n');

test('US-060-AC1: the six fields save to the Fountain title page keys and restore on open', async ({ page }) => {
  await openTitle(page, FILE);
  // Restored on open: each field shows its key's value.
  const shown: Record<string, string> = {
    Title: 'THE LATE SHIFT',
    Byline: 'Written by',
    Author: 'Ana Reyes',
    'Based on': 'a story by J. Doe',
    Copyright: '(c) Ana Reyes',
    Contact: 'ana@example.com',
  };
  for (const [label, value] of Object.entries(shown)) await expect(field(page, label), label).toHaveValue(value);

  // Edited: each field is written to its key.
  await field(page, 'Title').fill('NIGHT BUS');
  await field(page, 'Byline').fill('Screenplay by');
  await field(page, 'Author').fill('Sam Ortiz');
  await field(page, 'Based on').fill('the novel by K. Lee');
  await field(page, 'Copyright').fill('(c) Sam Ortiz');
  await field(page, 'Contact').fill('sam@example.com');
  const text = await savedText(page);
  expect(titleOf(text)).toEqual([
    { key: 'Title', value: 'NIGHT BUS' },
    { key: 'Credit', value: 'Screenplay by' },
    { key: 'Author', value: 'Sam Ortiz' },
    { key: 'Source', value: 'the novel by K. Lee' },
    { key: 'Copyright', value: '(c) Sam Ortiz' },
    { key: 'Contact', value: 'sam@example.com' },
  ]);
  expect(text.endsWith(BODY)).toBe(true);

  // Reopened from the saved file in a fresh launch: the fields show the saved values.
  await openTitle(page, text, '/scripts/Reopened.fountain');
  await expect(field(page, 'Title')).toHaveValue('NIGHT BUS');
  await expect(field(page, 'Byline')).toHaveValue('Screenplay by');
  await expect(field(page, 'Author')).toHaveValue('Sam Ortiz');
  await expect(field(page, 'Based on')).toHaveValue('the novel by K. Lee');
  await expect(field(page, 'Copyright')).toHaveValue('(c) Sam Ortiz');
  await expect(field(page, 'Contact')).toHaveValue('sam@example.com');
});

test('US-060-AC2: the preview updates as the writer types', async ({ page }) => {
  await openTitle(page, FILE);
  await expect(preview(page)).toContainText('THE LATE SHIFT');
  await expect(preview(page)).toContainText('Written by');
  await expect(preview(page)).toContainText('Ana Reyes');
  await expect(preview(page)).toContainText('a story by J. Doe');
  await expect(preview(page)).toContainText('(c) Ana Reyes');
  await expect(preview(page)).toContainText('ana@example.com');
  const title = field(page, 'Title');
  await title.fill('');
  await expect(preview(page)).not.toContainText('THE LATE SHIFT');
  await title.pressSequentially('NIG');
  await expect(preview(page).getByTestId('preview-title')).toHaveText('NIG');
  await title.pressSequentially('HT BUS');
  await expect(preview(page).getByTestId('preview-title')).toHaveText('NIGHT BUS');
  await field(page, 'Author').focus();
  await page.keyboard.press('End');
  await page.keyboard.type(' Jr.');
  await expect(preview(page)).toContainText('Ana Reyes Jr.');
});

test('US-060-AC3: Contact accepts several lines, saves them, shows them, and restores them', async ({ page }) => {
  await openTitle(page, FILE);
  const contact = field(page, 'Contact');
  await contact.focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('+1 555 0100');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Agent: R. Mills');
  const lines = 'ana@example.com\n+1 555 0100\nAgent: R. Mills';
  await expect(contact).toHaveValue(lines);
  // The preview shows each line on its own line.
  const shown = await page.getByTestId('preview-contact').evaluate((e) => (e as HTMLElement).innerText);
  expect(shown).toBe(lines);
  const text = await savedText(page);
  expect(titleOf(text).find((f) => f.key === 'Contact')?.value).toBe(lines);
  expect(text.endsWith(BODY)).toBe(true);

  await openTitle(page, text, '/scripts/Reopened.fountain');
  await expect(field(page, 'Contact')).toHaveValue(lines);
});

test('US-060-AC4: an empty field is omitted from the file and the preview', async ({ page }) => {
  await openTitle(page, FILE);
  await field(page, 'Byline').fill('');
  await field(page, 'Based on').fill('');
  await field(page, 'Contact').fill('');
  const text = await savedText(page);
  expect(titleOf(text).map((f) => f.key)).toEqual(['Title', 'Author', 'Copyright']);
  expect(text).not.toMatch(/^(Credit|Source|Contact):/m);
  // The preview shows only the filled fields: no label, prefix, or empty line for the others.
  const pv = page.getByRole('region', { name: 'Title page preview' });
  await expect(pv).not.toContainText('Based on');
  await expect(pv).not.toContainText('Written by');
  const parts = await pv.evaluate((e) => [...e.querySelectorAll('[data-field]')].map((d) => `${d.getAttribute('data-field')}=${(d as HTMLElement).innerText}`));
  expect(parts).toEqual(['Title=THE LATE SHIFT', 'Author=Ana Reyes', 'Copyright=(c) Ana Reyes']);

  // Filled again: back in the file and the preview.
  await field(page, 'Based on').fill('a story by J. Doe');
  expect(titleOf(await savedText(page)).map((f) => f.key)).toEqual(['Title', 'Author', 'Source', 'Copyright']);
  await expect(pv).toContainText('Based on a story by J. Doe');
});

test('US-060-AC5: at 1024×640 the form and preview stack vertically and both are reachable by scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await openTitle(page, FILE);
  const formBox = (await page.getByRole('form', { name: 'Title page details' }).boundingBox())!;
  const previewBox = (await page.getByRole('region', { name: 'Title page preview' }).boundingBox())!;
  // Stacked: the preview starts below the form, not beside it.
  expect(previewBox.y).toBeGreaterThanOrEqual(formBox.y + formBox.height);
  expect(previewBox.x).toBeLessThan(formBox.x + formBox.width);
  // Nothing is cut off sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Both are reachable by scrolling: the last field, and the foot of the preview page.
  const contact = page.getByLabel('Contact', { exact: true });
  await contact.scrollIntoViewIfNeeded();
  await expect(contact).toBeInViewport();
  await contact.focus();
  await expect(contact).toBeFocused();
  const foot = page.getByTestId('preview-contact');
  await foot.scrollIntoViewIfNeeded();
  await expect(foot).toBeInViewport();
  await page.getByLabel('Title', { exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByLabel('Title', { exact: true })).toBeInViewport();
});
