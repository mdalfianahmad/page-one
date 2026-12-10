// Scripts for the pages tests: plain Action paragraphs, one layout line each plus the blank line above it.
// A US Letter page (52 lines) holds 26 of them, an A4 page (56 lines) 28.
import { action, doc, type Doc } from '../../../src/core/model';

export const actionLines = (n: number): string[] => Array.from({ length: n }, (_, i) => `Line ${i + 1}.`);

export const actionsDoc = (n: number, paper: Doc['paper'] = null): Doc => doc({ paper }, ...actionLines(n).map((t) => action(t)));

/** The same script as Fountain text, as a file on disk holds it. */
export const actionsText = (n: number, paper: Doc['paper'] = null): string =>
  actionLines(n).join('\n\n') + '\n' + (paper ? `\n/* page-one\npaper: ${paper}\nscratchpad:\n*/\n` : '');
