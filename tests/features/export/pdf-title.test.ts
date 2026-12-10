import { expect, test } from 'vitest';
import { layout } from '../../../src/core/layout';
import { action, doc, heading } from '../../../src/core/model';
import { PDF_GEOMETRY, renderPdf } from '../../../src/features/export';
import { linesOf, nodeFonts, readPdf } from './support';

const longScript = () => {
  const blocks = [];
  for (let i = 1; i <= 40; i++) blocks.push(heading(`INT. ROOM ${i} - DAY`), action(`Line ${i} of the long script.`));
  return blocks;
};

test('US-080-AC3: the title page is page one when Title is filled in, has no page number, and script numbering is unchanged', async () => {
  const titled = doc({ titlePage: [{ key: 'Title', value: 'LATE SHIFT' }, { key: 'Author', value: 'Maya Ortiz' }] }, ...longScript());
  const untitled = doc({ titlePage: [{ key: 'Title', value: '' }, { key: 'Author', value: 'Maya Ortiz' }] }, ...longScript());
  const script = layout(titled, { paper: 'letter' }).pages;
  expect(script.length).toBeGreaterThan(2);

  const withTitle = await readPdf(await renderPdf(titled, { paper: 'letter', fonts: nodeFonts() }));
  const without = await readPdf(await renderPdf(untitled, { paper: 'letter', fonts: nodeFonts() }));

  // Page one is the title page; an empty Title gives none.
  expect(withTitle.pages.length).toBe(script.length + 1);
  expect(without.pages.length).toBe(script.length);
  const titleText = linesOf(withTitle.pages[0]!).map((l) => l.text.trim());
  expect(titleText).toContain('LATE SHIFT');
  expect(titleText).toContain('Maya Ortiz');
  expect(titleText.some((t) => /^\d+\.$/.test(t))).toBe(false);

  // Script pages keep their own numbers: the second script page still shows "2.", the first shows none.
  const numberAt = (p: (typeof withTitle.pages)[number]) =>
    linesOf(p).find((l) => l.y > p.height - PDF_GEOMETRY.topMargin)?.text.trim() ?? null;
  expect(numberAt(withTitle.pages[1]!)).toBeNull();
  for (let i = 1; i < script.length; i++) {
    expect(numberAt(withTitle.pages[i + 1]!)).toBe(`${script[i]!.number}.`);
    expect(numberAt(without.pages[i]!)).toBe(`${script[i]!.number}.`);
  }
  expect(numberAt(withTitle.pages[2]!)).toBe('2.');
});
