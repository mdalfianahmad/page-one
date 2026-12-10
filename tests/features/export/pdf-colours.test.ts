// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { action, character, dialog, doc, heading, transition } from '../../../src/core/model';
import { renderPdf } from '../../../src/features/export';
import { applyTheme, THEMES } from '../../../src/features/theme';
import { nodeFonts, readPdf } from './support';

test('US-064-AC3: the PDF is black text on white in every theme', async () => {
  const d = doc(
    { titlePage: [{ key: 'Title', value: 'LATE SHIFT' }] },
    heading('INT. DINER - NIGHT'),
    action([{ text: 'Maya ' }, { text: 'waits', underline: true, bold: true }]),
    character('MAYA'),
    dialog('Coffee.'),
    transition('CUT TO:'),
  );
  for (const theme of THEMES) {
    applyTheme(theme);
    expect(document.documentElement.dataset.theme).toBe(theme);
    const pdf = await readPdf(await renderPdf(d, { paper: 'letter', fonts: nodeFonts() }));
    for (const p of pdf.pages) {
      expect(p.runs.length).toBeGreaterThan(0);
      // Every colour set is black, and nothing paints a background: the page stays white.
      expect(new Set(p.fills)).toEqual(new Set(['0 0 0']));
      expect(p.rects).toBe(0);
    }
  }
});
