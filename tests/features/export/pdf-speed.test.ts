import { expect, test } from 'vitest';
import { layout } from '../../../src/core/layout';
import { exportPdfText } from '../../../src/features/export';
import { fixtureDoc, nodeFonts, readPdf } from './support';

// Elapsed time is measured with performance.now(), as the other speed criteria do; it is a duration, never a date.
test('US-080-AC6: feature-120.fountain exports in under 5 seconds in Node', async () => {
  const doc = fixtureDoc('feature-120.fountain');
  const fonts = nodeFonts();
  // eslint-disable-next-line no-restricted-syntax -- US-080-AC6 is a time budget measured in Node
  const start = performance.now();
  const text = await exportPdfText(doc, { paper: 'letter', fonts });
  // eslint-disable-next-line no-restricted-syntax -- see above
  const elapsed = performance.now() - start;
  expect(elapsed).toBeLessThan(5000);
  const pdf = await readPdf(Uint8Array.from(text, (c) => c.charCodeAt(0)));
  expect(pdf.pages.length).toBe(layout(doc, { paper: 'letter' }).pages.length + 1);
}, 30_000);
