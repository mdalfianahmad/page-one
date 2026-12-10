// Plain text export (US-081): the layout engine's lines, each indented with spaces to its column. Wrapping
// is the layout's; nothing here breaks a line. Act, beat, and raw blocks (notes, comments, synopses, and
// markup the app does not format) are left out, so no Fountain markers reach the file; the title page and
// the scratchpad are not part of the layout at all.
import { layout } from '../../core/layout';
import type { Doc, Eol, Paper } from '../../core/model';

export function formatPlainText(doc: Doc, options: { paper: Paper; eol: Eol }): string {
  const script: Doc = { ...doc, titlePage: [], scratchpad: '', blocks: doc.blocks.filter((b) => b.kind === 'element') };
  const out: string[] = [];
  for (const page of layout(script, { paper: options.paper }).pages) {
    if (out.length > 0 && out[out.length - 1] !== '') out.push('');
    for (const l of page.lines) out.push(l.text === '' ? '' : ' '.repeat(l.col) + l.text);
  }
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out.map((l) => l + options.eol).join('');
}
