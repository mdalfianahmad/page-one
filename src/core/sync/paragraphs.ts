// Paragraph splitting for the three-way merge (US-097-AC1, AC6).
// A paragraph is a run of non-blank lines plus the blank lines after it. Splitting keeps every byte:
// joining `body + gap` of all paragraphs gives back the input exactly.

export type Eol = '\n' | '\r\n';

export interface Paragraph {
  /** Line contents of the non-blank lines, joined with '\n', no terminators. Used for comparison. */
  key: string;
  /** Exact bytes of the non-blank lines, terminators included (the last may have none at end of file). */
  body: string;
  /** Exact bytes of the blank lines after the body. */
  gap: string;
  /** Number of blank lines in `gap`. */
  gapCount: number;
}

/** Splits into lines, each keeping its own terminator ('\n' or '\r\n'). */
function lines(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (;;) {
    const nl = text.indexOf('\n', start);
    if (nl < 0) {
      if (start < text.length) out.push(text.slice(start));
      return out;
    }
    out.push(text.slice(start, nl + 1));
    start = nl + 1;
  }
}

function content(line: string): string {
  if (line.endsWith('\r\n')) return line.slice(0, -2);
  if (line.endsWith('\n')) return line.slice(0, -1);
  return line;
}

export function splitParagraphs(text: string): Paragraph[] {
  const out: Paragraph[] = [];
  let cur: Paragraph | null = null;
  for (const line of lines(text)) {
    const c = content(line);
    if (c === '') {
      // Blank lines before any text form a paragraph with an empty body.
      if (!cur) {
        cur = { key: '', body: '', gap: '', gapCount: 0 };
        out.push(cur);
      }
      cur.gap += line;
      cur.gapCount += 1;
      continue;
    }
    if (!cur || cur.gapCount > 0) {
      cur = { key: c, body: line, gap: '', gapCount: 0 };
      out.push(cur);
    } else {
      cur.key = cur.body === '' ? c : `${cur.key}\n${c}`;
      cur.body += line;
    }
  }
  return out;
}

/** The file's line ending style: CRLF when CRLF terminators are at least as many as bare LF ones. */
export function eolOf(text: string): Eol | null {
  let crlf = 0;
  let lf = 0;
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) {
    if (i > 0 && text[i - 1] === '\r') crlf += 1;
    else lf += 1;
  }
  if (crlf === 0 && lf === 0) return null;
  return crlf >= lf ? '\r\n' : '\n';
}

export function convertEol(text: string, eol: Eol): string {
  const lf = text.replace(/\r\n/g, '\n');
  return eol === '\n' ? lf : lf.replace(/\n/g, '\r\n');
}
