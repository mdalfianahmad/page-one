import type { CheckDef } from '../../app/types';
import { layout, pageNumberLabel, relayout } from '../../core/layout';
import { action, doc, heading, speech } from '../../core/model';

const fill = (n: number): string => Array.from({ length: n }, (_, i) => `Line ${i + 1}.`).join('\n');

/** The layout engine wraps, breaks pages and re-lays out incrementally the same way in this engine as in Node. */
const layoutCheck: CheckDef = {
  name: 'layout-engine',
  run() {
    const sixty = 'a'.repeat(29) + ' ' + 'b'.repeat(30);
    const d = doc(
      heading('INT. ROOM - NIGHT'),
      action(sixty),
      action(`${sixty}c`),
      action(fill(39)),
      ...speech('MAYA', fill(6)),
      action('😀'.repeat(61)),
    );
    const { pages } = layout(d, { paper: 'letter' });
    const lines = pages.flatMap((p) => p.lines);
    const actions = lines.filter((l) => l.kind === 'action').map((l) => l.text);
    if (actions[0] !== sixty || actions[1] !== 'a'.repeat(29) || actions[2] !== `${'b'.repeat(30)}c`) {
      throw new Error('60/61 column wrap differs');
    }
    if (pages.length !== 2 || pages[0]!.lines.length !== 52) throw new Error(`unexpected pages: ${pages.map((p) => p.lines.length).join(',')}`);
    if (pages[0]!.lines[51]!.text !== '(MORE)' || pages[1]!.lines[0]!.text !== "MAYA (CONT'D)") throw new Error('dialog split differs');
    if (pageNumberLabel(pages[0]!) !== null || pageNumberLabel(pages[1]!)?.text !== '2.') throw new Error('page numbers differ');
    const emoji = lines.filter((l) => l.text.startsWith('😀')).map((l) => [...l.text].length).join(',');
    if (emoji !== '60,1') throw new Error(`code point widths differ: ${emoji}`);
    const prev = layout(d, { paper: 'letter' });
    const edited = { ...d, blocks: [...d.blocks.slice(0, 3), action(fill(3)), ...d.blocks.slice(4)] };
    if (JSON.stringify(relayout(prev, edited, { paper: 'letter' }, 3)) !== JSON.stringify(layout(edited, { paper: 'letter' }))) {
      throw new Error('incremental re-layout differs from a full layout');
    }
    return `${pages.length} pages, ${lines.length} lines`;
  },
};

export default layoutCheck;
