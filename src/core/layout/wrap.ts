// Word wrapping by code point count (PRD: Page layout). Pure; no measurement, no locale.
import type { Span } from '../model';

export interface WrappedLine {
  text: string;
  spans: Span[];
}

type Style = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; // bit 0 bold, bit 1 italic, bit 2 underline

function styleOf(span: Span): Style {
  return ((span.bold ? 1 : 0) | (span.italic ? 2 : 0) | (span.underline ? 4 : 0)) as Style;
}

function spanOf(text: string, style: Style): Span {
  const s: Span = { text };
  if (style & 1) s.bold = true;
  if (style & 2) s.italic = true;
  if (style & 4) s.underline = true;
  return s;
}

/** Code points and their emphasis style, one entry per column. */
interface Run {
  cps: string[];
  styles: Style[];
}

function toLine(run: Run, start: number, end: number): WrappedLine {
  const spans: Span[] = [];
  let text = '';
  let i = start;
  while (i < end) {
    const style = run.styles[i]!;
    let j = i;
    let part = '';
    while (j < end && run.styles[j] === style) {
      part += run.cps[j];
      j += 1;
    }
    spans.push(spanOf(part, style));
    text += part;
    i = j;
  }
  return { text, spans };
}

/** Line ranges [start, end) for one paragraph (no '\n' inside) wrapped at `width` columns. */
function breakParagraph(cps: string[], from: number, to: number, width: number): [number, number][] {
  const out: [number, number][] = [];
  let start = from;
  while (to - start > width) {
    let i = start + width;
    while (i > start && cps[i] !== ' ') i -= 1;
    let end = i;
    while (end > start && cps[end - 1] === ' ') end -= 1;
    if (i > start && end > start) {
      out.push([start, end]);
      start = i + 1;
      while (start < to && cps[start] === ' ') start += 1;
      if (start === to) return out;
    } else {
      // No space to break at: a word longer than the column is broken at the column width.
      out.push([start, start + width]);
      start += width;
    }
  }
  out.push([start, to]);
  return out;
}

/** Wrap spans at `width` code points per line; '\n' inside the text starts a new line. */
export function wrapSpans(spans: Span[], width: number): WrappedLine[] {
  const run: Run = { cps: [], styles: [] };
  for (const span of spans) {
    const style = styleOf(span);
    for (const cp of span.text) {
      run.cps.push(cp);
      run.styles.push(style);
    }
  }
  const lines: WrappedLine[] = [];
  let p = 0;
  for (let i = 0; i <= run.cps.length; i += 1) {
    if (i === run.cps.length || run.cps[i] === '\n') {
      for (const [a, b] of breakParagraph(run.cps, p, i, width)) lines.push(toLine(run, a, b));
      p = i + 1;
    }
  }
  return lines;
}
