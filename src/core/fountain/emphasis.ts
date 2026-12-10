// Emphasis: `**bold**`, `*italic*`, `***bold italic***`, `_underline_`; `\*`, `\_`, `\\` are literal.
import type { Span } from '../model';

interface Marker {
  ch: '*' | '_';
  len: number;
  matched: boolean;
}

type Token =
  | { t: 'text'; s: string }
  | { t: 'run'; ch: '*' | '_'; closes: Marker[]; open: Marker | null; literal: number };

type Flags = { bold: number; italic: number; underline: number };

function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  let text = '';
  let i = 0;
  while (i < line.length) {
    const c = line[i];
    if (c === '\\' && i + 1 < line.length && (line[i + 1] === '*' || line[i + 1] === '_' || line[i + 1] === '\\')) {
      text += line[i + 1];
      i += 2;
      continue;
    }
    if (c === '*' || c === '_') {
      let j = i;
      while (j < line.length && line[j] === c) j++;
      if (text) tokens.push({ t: 'text', s: text });
      text = '';
      tokens.push({ t: 'run', ch: c, closes: [], open: null, literal: j - i });
      i = j;
      continue;
    }
    text += c;
    i += 1;
  }
  if (text) tokens.push({ t: 'text', s: text });
  return tokens;
}

function apply(flags: Flags, m: Marker, delta: number): void {
  if (m.ch === '_') flags.underline += delta;
  else {
    if (m.len !== 2) flags.italic += delta;
    if (m.len >= 2) flags.bold += delta;
  }
}

/** Spans of one line of Fountain text. */
export function parseLine(line: string): Span[] {
  const tokens = tokenize(line);
  const stack: Marker[] = [];
  for (const tok of tokens) {
    if (tok.t !== 'run') continue;
    let n = tok.literal;
    while (n > 0 && stack.length > 0) {
      const top = stack[stack.length - 1]!;
      if (top.ch !== tok.ch || top.len > n) break;
      stack.pop();
      top.matched = true;
      tok.closes.push(top);
      n -= top.len;
    }
    if (n > 0 && ((tok.ch === '*' && n <= 3) || (tok.ch === '_' && n === 1))) {
      tok.open = { ch: tok.ch, len: n, matched: false };
      stack.push(tok.open);
      n = 0;
    }
    tok.literal = n;
  }
  const spans: Span[] = [];
  const flags: Flags = { bold: 0, italic: 0, underline: 0 };
  const push = (s: string): void => {
    if (!s) return;
    const span: Span = { text: s };
    if (flags.bold > 0) span.bold = true;
    if (flags.italic > 0) span.italic = true;
    if (flags.underline > 0) span.underline = true;
    const last = spans[spans.length - 1];
    if (last && sameStyle(last, span)) last.text += s;
    else spans.push(span);
  };
  for (const tok of tokens) {
    if (tok.t === 'text') {
      push(tok.s);
      continue;
    }
    for (const m of tok.closes) apply(flags, m, -1);
    if (tok.open) {
      if (tok.open.matched) apply(flags, tok.open, 1);
      else push(tok.ch.repeat(tok.open.len));
    }
    if (tok.literal > 0) push(tok.ch.repeat(tok.literal));
  }
  return spans;
}

export function sameStyle(a: Span, b: Span): boolean {
  return !!a.bold === !!b.bold && !!a.italic === !!b.italic && !!a.underline === !!b.underline;
}

/** Spans of several lines; lines are joined with plain `\n`. */
export function parseLines(lines: string[]): Span[] {
  const out: Span[] = [];
  lines.forEach((line, i) => {
    const parts = i > 0 ? [{ text: '\n' }, ...parseLine(line)] : parseLine(line);
    for (const p of parts) {
      const last = out[out.length - 1];
      if (last && sameStyle(last, p)) last.text += p.text;
      else out.push({ ...p });
    }
  });
  return out;
}

const escape = (s: string): string => s.replace(/[\\*_]/g, (c) => `\\${c}`);

/** Fountain text for spans; a span crossing a line break is closed and reopened on each line. */
export function formatSpans(spans: Span[]): string {
  const lines: string[] = [''];
  for (const span of spans) {
    span.text.split('\n').forEach((part, i) => {
      if (i > 0) lines.push('');
      if (!part) return;
      const stars = span.bold && span.italic ? '***' : span.bold ? '**' : span.italic ? '*' : '';
      const u = span.underline ? '_' : '';
      lines[lines.length - 1] += `${u}${stars}${escape(part)}${stars}${u}`;
    });
  }
  return lines.join('\n');
}
