// Page layout engine (PRD: Page layout; CONTRACTS.md: Layout). A pure function of the document and paper size.
import { LINES_PER_PAGE } from '../constants';
import type { Doc, LayoutLine, LayoutOptions, LayoutPage, LayoutResult } from '../model';
import { appendElements, type LaidElement } from './elements';

const blank = (): LayoutLine => ({ blockId: null, kind: 'blank', col: 0, text: '', spans: [] });

export function layout(doc: Doc, options: LayoutOptions): LayoutResult {
  const els: LaidElement[] = [];
  appendElements(els, doc.blocks);
  const cap = LINES_PER_PAGE[options.paper];
  const pages: LayoutPage[] = [{ number: 1, lines: [] }];
  for (const el of els) {
    el.lines.forEach((l, i) => {
      let page = pages[pages.length - 1]!;
      const needBlank = i === 0 && el.blankBefore && page.lines.length > 0;
      if (page.lines.length + (needBlank ? 2 : 1) > cap) {
        page = { number: pages.length + 1, lines: [] };
        pages.push(page);
      } else if (needBlank) page.lines.push(blank());
      page.lines.push({ blockId: el.blockId, kind: el.type, col: el.cols[i]!, text: l.text, spans: l.spans });
    });
  }
  return { pages };
}
