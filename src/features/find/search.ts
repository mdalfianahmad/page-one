// Matches of a find query in the editor's document (US-029). Pure.
// The editor holds script text without emphasis markers (emphasis is marks on the text), so matching the
// lines' text ignores emphasis in the script; marker characters typed into the query are ignored too.
import type { Node as PMNode } from 'prosemirror-model';

export interface Match {
  from: number;
  to: number;
}

/** The query as searched: emphasis markers removed (US-029-AC2). */
export const searchText = (query: string): string => query.replace(/[*_]/g, '');

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every match in script lines, in document order, ignoring case (US-029-AC2). Matches never cross lines. */
export function findMatches(doc: PMNode, query: string): Match[] {
  const q = searchText(query);
  if (!q) return [];
  const re = new RegExp(escape(q), 'giu');
  const out: Match[] = [];
  doc.forEach((line, offset) => {
    if (line.type.name !== 'element') return;
    const text = line.textContent;
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (m[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      out.push({ from: offset + 1 + m.index, to: offset + 1 + m.index + m[0].length });
    }
  });
  return out;
}
