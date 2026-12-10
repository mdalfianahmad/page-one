// Which block a file line belongs to, from the source text every block was read from.
import { write } from '../../core/fountain';
import type { BlockId, Doc } from '../../core/model';

const lineCount = (text: string) => (text.match(/\n/g) ?? []).length;

/** Maps each 1-based file line to the id of the block read from it; title page and closing block lines map to nothing. */
export function blockLines(read: Doc): (line: number) => BlockId | null {
  const full = write(read);
  const ranges: { from: number; to: number; id: BlockId }[] = [];
  let cursor = 0;
  for (const b of read.blocks) {
    if (!b.src) continue;
    const at = full.indexOf(b.src.text, cursor);
    if (at < 0) continue;
    const from = lineCount(full.slice(0, at)) + 1;
    ranges.push({ from, to: from + Math.max(lineCount(b.src.text), 1), id: b.id });
    cursor = at + b.src.text.length;
  }
  return (line) => ranges.find((r) => line >= r.from && line < r.to)?.id ?? null;
}
