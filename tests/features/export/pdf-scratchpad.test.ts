import { expect, test } from 'vitest';
import { action, beat, doc, heading } from '../../../src/core/model';
import { renderPdf } from '../../../src/features/export';
import { nodeFonts, readPdf } from './support';

test('US-061-AC4: scratchpad text never appears in the PDF', async () => {
  const notes = 'SECRET NOTE: kill the uncle in act two';
  const d = doc({ scratchpad: notes, titlePage: [{ key: 'Title', value: 'LATE SHIFT' }] }, beat('Once upon a time'), heading('INT. DINER - NIGHT'), action('Maya waits.'));
  const pdf = await readPdf(await renderPdf(d, { paper: 'letter', fonts: nodeFonts() }));
  const all = pdf.pages.flatMap((p) => p.runs.map((r) => r.text)).join('\n');
  expect(all).toContain('Maya waits.');
  expect(all).not.toContain('SECRET');
  expect(all).not.toContain('uncle');
  // Nor anywhere in the file's bytes (metadata, outlines, or annotations).
  const text = new TextDecoder().decode(await renderPdf(d, { paper: 'letter', fonts: nodeFonts() }));
  expect(text).not.toContain('SECRET');
});
