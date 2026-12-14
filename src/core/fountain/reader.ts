// Fountain reader: text -> Doc. Every byte of the input lands in exactly one place:
// the head (title page), one block's `src`, or the closing page-one comment block.
import { newId } from '../model';
import type { Block, Diagnostic, Doc, ElementBlock, ElementType, Eol, Paper, TitleField } from '../model';
import { BEAT_DONE, FIXED, REASON, STORYLINE, classify, isBlank, isParenthetical, isSynopsis, synopsisText } from './classify';
import type { Shape } from './classify';
import { parseLine, parseLines } from './emphasis';
import { rememberDoc, rememberNext } from './meta';
import type { DocMeta } from './meta';

interface Line {
  text: string;
  raw: string;
}

/** Index access for arrays the caller has bounds-checked. */
const at = <T>(a: readonly T[], i: number): T => a[i] as T;

/** A run of non-blank lines [start, end) followed by blank lines up to `blankEnd`. */
interface Para {
  start: number;
  end: number;
  blankEnd: number;
}

export function splitLines(s: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  while (start < s.length) {
    const nl = s.indexOf('\n', start);
    if (nl === -1) {
      lines.push({ text: s.slice(start), raw: s.slice(start) });
      break;
    }
    const end = nl > start && s[nl - 1] === '\r' ? nl - 1 : nl;
    lines.push({ text: s.slice(start, end), raw: s.slice(start, nl + 1) });
    start = nl + 1;
  }
  return lines;
}

export function detectEol(s: string): Eol {
  const nl = s.indexOf('\n');
  return nl > 0 && s[nl - 1] === '\r' ? '\r\n' : '\n';
}

const KEY_LINE = /^(\p{L}[\p{L}\p{N} _-]*):(.*)$/u;
const CONTINUATION = /^(?:\t| {2,})\S/;

/** True when a line would start a title page at the very top of a file. */
export const looksLikeTitleKey = (line: string): boolean => KEY_LINE.test(line);

function readTitlePage(lines: Line[]): { fields: TitleField[]; end: number } | null {
  if (lines.length === 0 || !KEY_LINE.test(at(lines, 0).text)) return null;
  const fields: TitleField[] = [];
  let substantial = false;
  let i = 0;
  for (; i < lines.length && !isBlank(at(lines, i).text); i++) {
    const text = at(lines, i).text;
    const key = KEY_LINE.exec(text);
    if (key) {
      const value = (key[2] ?? '').trim();
      if (value) substantial = true;
      fields.push({ key: (key[1] ?? '').trimEnd(), value });
    } else if (CONTINUATION.test(text) && fields.length > 0) {
      const f = at(fields, fields.length - 1);
      f.value = f.value ? `${f.value}\n${text.trim()}` : text.trim();
      substantial = true;
    } else {
      return null;
    }
  }
  return substantial ? { fields, end: i } : null;
}

function findTrailer(lines: Line[], from: number): number {
  let last = lines.length - 1;
  while (last >= from && isBlank(at(lines, last).text)) last--;
  if (last < from || at(lines, last).text.trim() !== '*/') return -1;
  for (let i = last - 1; i >= from; i--) {
    const t = at(lines, i).text;
    if (t.trimEnd() === '/* page-one') return i;
    if (t.includes('*/')) return -1;
  }
  return -1;
}

function readTrailer(lines: Line[]): { paper: Paper | null; scratchpad: string } {
  let paper: Paper | null = null;
  const body = lines.slice(1);
  let last = body.length - 1;
  while (last >= 0 && at(body, last).text.trim() !== '*/') last--;
  const inner = body.slice(0, Math.max(last, 0)).map((l) => l.text);
  let i = 0;
  for (; i < inner.length && at(inner, i).trim() !== 'scratchpad:'; i++) {
    const m = /^paper:\s*(\S*)\s*$/.exec(at(inner, i).trim());
    if (m && (m[1] === 'letter' || m[1] === 'a4')) paper = m[1];
  }
  const scratch = inner.slice(i + 1).map((l) => l.replace(/\*\\\//g, '*/'));
  return { paper, scratchpad: scratch.join('\n') };
}

function paragraphs(lines: Line[], from: number, to: number): Para[] {
  const out: Para[] = [];
  let i = from;
  while (i < to) {
    let end = i;
    if (at(lines, i).text.trim().startsWith('/*')) {
      // A comment runs to the line holding `*/`, across blank lines.
      const firstClose = at(lines, i).text.indexOf('*/', at(lines, i).text.indexOf('/*') + 2);
      let close = firstClose !== -1 ? i : -1;
      for (let k = i + 1; close === -1 && k < to; k++) if (at(lines, k).text.includes('*/')) close = k;
      end = close === -1 ? i : close + 1;
    }
    while (end < to && !isBlank(at(lines, end).text)) end++;
    if (end === i) end = i + 1;
    // A section line starts its own paragraph even with text directly under it.
    if (at(lines, i).text.startsWith('#') && end > i + 1) end = i + 1;
    let blankEnd = end;
    while (blankEnd < to && isBlank(at(lines, blankEnd).text)) blankEnd++;
    out.push({ start: i, end, blankEnd });
    i = blankEnd;
  }
  return out;
}

const join = (lines: Line[], from: number, to: number): string => {
  let s = '';
  for (let i = from; i < to; i++) s += at(lines, i).raw;
  return s;
};

function element(type: ElementType, text: string, src: string): ElementBlock {
  return { kind: 'element', id: newId(), type, spans: parseLine(text), src: { text: src } };
}

export function parse(text: string): Doc {
  const bom = text.startsWith('﻿') ? '﻿' : '';
  const lines = splitLines(text.slice(bom.length));
  const eol = detectEol(text);
  const title = readTitlePage(lines);
  let bodyStart = title ? title.end : 0;
  while (bodyStart < lines.length && isBlank(at(lines, bodyStart).text)) bodyStart++;
  const trailerAt = findTrailer(lines, bodyStart);
  const bodyEnd = trailerAt === -1 ? lines.length : trailerAt;

  const blocks: Block[] = [];
  const diagnostics: Diagnostic[] = [];
  const paras = paragraphs(lines, bodyStart, bodyEnd);
  const texts = (p: Para): string[] => lines.slice(p.start, p.end).map((l) => l.text);
  const single = (p: Para | undefined): string | null => (p && p.end - p.start === 1 ? at(lines, p.start).text.trim() : null);

  for (let n = 0; n < paras.length; n++) {
    const p = at(paras, n);
    const shape: Shape = classify(texts(p));
    const note = (reason: string): void => {
      diagnostics.push({ line: p.start + 1, reason });
    };
    const rawBlock = (reason: string): void => {
      note(reason);
      blocks.push({
        kind: 'raw',
        id: newId(),
        text: texts(p).join('\n'),
        reason,
        src: { text: join(lines, p.start, p.blankEnd) },
      });
    };
    switch (shape.kind) {
      case 'raw':
        rawBlock(shape.reason);
        break;
      case 'synopsis':
        rawBlock(REASON.synopsis);
        break;
      case 'note':
        rawBlock(REASON.note);
        break;
      case 'act':
        blocks.push({ kind: 'act', id: newId(), title: shape.title, src: { text: join(lines, p.start, p.blankEnd) } });
        break;
      case 'beat':
      case 'heading': {
        let last = p;
        let description: string | undefined;
        let marker: string | null = null;
        const next = single(at(paras, n + 1));
        if (next !== null && isSynopsis(next)) {
          description = synopsisText(next);
          n++;
          last = at(paras, n);
        }
        const after = single(at(paras, n + 1));
        if (after !== null && (shape.kind === 'beat' ? BEAT_DONE.test(after) : STORYLINE.test(after))) {
          marker = after;
          n++;
          last = at(paras, n);
        }
        // US-113-AC4: a scene's last optional paragraph marks it fixed.
        let fixed = false;
        const pin = shape.kind === 'beat' ? null : single(at(paras, n + 1));
        if (pin !== null && FIXED.test(pin)) {
          fixed = true;
          n++;
          last = at(paras, n);
        }
        const src = { text: join(lines, p.start, last.blankEnd) };
        if (shape.kind === 'beat') {
          blocks.push({ kind: 'beat', id: newId(), title: shape.title, description: description ?? '', done: marker !== null, src });
        } else {
          const h = element('scene_heading', shape.text, src.text);
          if (description !== undefined) h.summary = description;
          if (marker !== null) h.storyline = (STORYLINE.exec(marker)?.[1] ?? '').trim();
          if (fixed) h.fixed = true;
          blocks.push(h);
        }
        break;
      }
      case 'transition':
        blocks.push(element('transition', shape.text, join(lines, p.start, p.blankEnd)));
        break;
      case 'speech': {
        const last = p.end - 1;
        blocks.push(element('character', shape.name, join(lines, p.start, p.start === last ? p.blankEnd : p.start + 1)));
        for (let i = p.start + 1; i <= last; i++) {
          const t = at(lines, i).text.trim();
          const src = join(lines, i, i === last ? p.blankEnd : i + 1);
          blocks.push(element(isParenthetical(t) ? 'parenthetical' : 'dialog', t, src));
        }
        break;
      }
      case 'action': {
        if (shape.possibleName) note(REASON.possibleName);
        blocks.push({
          kind: 'element',
          id: newId(),
          type: shape.type,
          spans: parseLines(shape.lines),
          src: { text: join(lines, p.start, p.blankEnd) },
        });
        break;
      }
    }
  }

  blocks.forEach((b, i) => {
    if (b.src) rememberNext(b.src, blocks[i + 1]?.id ?? null);
  });

  const trailerInfo = trailerAt === -1 ? null : readTrailer(lines.slice(trailerAt));
  const doc: Doc = {
    titlePage: title ? title.fields : [],
    blocks,
    paper: trailerInfo?.paper ?? null,
    scratchpad: trailerInfo?.scratchpad ?? '',
    eol,
    diagnostics,
  };
  const meta: DocMeta = {
    head: bom + join(lines, 0, bodyStart),
    bom,
    titlePage: doc.titlePage.map((f) => ({ ...f })),
    trailer: trailerInfo ? { text: join(lines, trailerAt, lines.length), ...trailerInfo } : null,
  };
  rememberDoc(doc, meta);
  return doc;
}
