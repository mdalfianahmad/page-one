// Fountain writer: Doc -> text. Unedited parts are written from their source bytes;
// edited and new parts are written in canonical form, forced only where needed.
import type { Block, Doc, ElementBlock, TitleField } from '../model';
import { classify, isUpper } from './classify';
import { looksLikeTitleKey } from './reader';
import { formatSpans } from './emphasis';
import { recallDoc, recallNext } from './meta';

const SPEECH_FOLLOWER = new Set(['dialog', 'parenthetical']);
const SPEECH = new Set(['character', 'dialog', 'parenthetical']);

/** True when `next` continues the speech that `b` belongs to, so no blank line goes between them. */
function continuesSpeech(b: Block, next: Block | undefined): boolean {
  return (
    b.kind === 'element' && SPEECH.has(b.type) && next !== undefined && next.kind === 'element' && SPEECH_FOLLOWER.has(next.type)
  );
}

/** Canonical lines (without line endings) for one block. Blank strings stand for blank lines. */
function canonical(b: Block, next: Block | undefined, atStart: boolean): string[] {
  switch (b.kind) {
    case 'act':
      return [`# ${b.title}`];
    case 'beat': {
      const out = [`## ${b.title}`];
      if (b.description) out.push('', `= ${b.description}`);
      if (b.done) out.push('', '[[beat: done]]');
      return out;
    }
    case 'raw':
      return b.text.split(/\r?\n/);
    case 'element':
      return element(b, next, atStart);
  }
}

function element(b: ElementBlock, next: Block | undefined, atStart: boolean): string[] {
  const text = formatSpans(b.spans);
  const lines = text.split('\n');
  // At the very start of a file with no title page, a `Key: value` line would be read as the title page.
  const reads = (candidate: string[]) =>
    atStart && looksLikeTitleKey(candidate[0] ?? '') ? ({ kind: 'raw', reason: 'title page' } as const) : classify(candidate);
  switch (b.type) {
    case 'scene_heading': {
      const s = reads([text]);
      const out = [s.kind === 'heading' && s.text === text.trim() ? text : `.${text}`];
      if (b.summary) out.push('', `= ${b.summary}`);
      if (b.storyline) out.push('', `[[storyline: ${b.storyline}]]`);
      if (b.fixed) out.push('', '[[fixed]]');
      return out;
    }
    case 'action':
    case 'shot':
    case 'text': {
      const body = b.type === 'action' ? lines : [...lines.slice(0, -1), `${lines[lines.length - 1] ?? ''} [[${b.type}]]`];
      const s = reads(body);
      // An upper-case Action line is always forced (US-072-AC4), so no tool reads it as a character cue.
      const first = body[0] ?? '';
      const upperAction = b.type === 'action' && isUpper(first);
      const ok = s.kind === 'action' && s.type === b.type && !upperAction && !first.startsWith('#') && !first.startsWith('!');
      return ok ? body : [`!${first}`, ...body.slice(1)];
    }
    case 'character': {
      const follows = next?.kind === 'element' && SPEECH_FOLLOWER.has(next.type);
      const s = follows ? reads([text, 'x']) : reads([text]);
      return [s.kind === 'speech' && s.name === text.trim() && !text.startsWith('@') ? text : `@${text}`];
    }
    case 'transition': {
      const s = reads([text]);
      return [s.kind === 'transition' && s.text === text.trim() && !text.startsWith('>') ? text : `> ${text}`];
    }
    case 'dialog':
    case 'parenthetical':
      return lines;
  }
}

function titleLines(fields: TitleField[]): string[] {
  const out: string[] = [];
  for (const f of fields) {
    const parts = f.value.split('\n');
    if (parts.length === 1) out.push(f.value ? `${f.key}: ${f.value}` : `${f.key}:`);
    else out.push(`${f.key}:`, ...parts.map((p) => `    ${p}`));
  }
  return out;
}

const sameFields = (a: TitleField[], b: TitleField[]): boolean =>
  a.length === b.length && a.every((f, i) => f.key === b[i]?.key && f.value === b[i]?.value);

/** 0: no final line ending; 1: ends with a line ending; 2: ends with a blank line. */
function ending(s: string): 0 | 1 | 2 {
  if (!s.endsWith('\n')) return 0;
  const body = s.endsWith('\r\n') ? s.slice(0, -2) : s.slice(0, -1);
  const lastLine = body.slice(body.lastIndexOf('\n') + 1);
  return body.length === 0 || lastLine.trim() === '' ? 2 : 1;
}

export function serialise(doc: Doc): string {
  const eol = doc.eol;
  const meta = recallDoc(doc);
  const lines = (ls: string[]): string => ls.map((l) => l + eol).join('');
  const parts: string[] = [];

  // Closing comment block.
  let trailer = '';
  if (meta?.trailer && meta.trailer.paper === doc.paper && meta.trailer.scratchpad === doc.scratchpad) {
    trailer = meta.trailer.text;
  } else if (doc.paper !== null || doc.scratchpad !== '') {
    const scratch = doc.scratchpad === '' ? [] : doc.scratchpad.split('\n').map((l) => l.replace(/\*\//g, '*\\/'));
    trailer = lines(['/* page-one', ...(doc.paper ? [`paper: ${doc.paper}`] : []), 'scratchpad:', ...scratch, '*/']);
  }
  const hasAfterHead = doc.blocks.length > 0 || trailer !== '';

  // Head: title page.
  let head: string;
  if (meta && sameFields(meta.titlePage, doc.titlePage)) {
    head = meta.head;
    const own = head.slice(meta.bom.length);
    if (own !== '' && hasAfterHead) {
      const e = ending(own);
      if (e === 0) head += eol + eol;
      else if (e === 1) head += eol;
    }
  } else {
    head = (meta?.bom ?? '') + lines(titleLines(doc.titlePage));
    if (doc.titlePage.length > 0 && hasAfterHead) head += eol;
  }
  parts.push(head);

  doc.blocks.forEach((b, i) => {
    const next = doc.blocks[i + 1];
    const speech = continuesSpeech(b, next);
    const followed = next !== undefined || trailer !== '';
    if (b.src) {
      let s = b.src.text;
      const e = ending(s);
      const moved = recallNext(b.src) !== undefined && recallNext(b.src) !== (next?.id ?? null);
      if (followed && e === 0) s += speech ? eol : eol + eol;
      else if (followed && e === 1 && !speech && moved) s += eol;
      parts.push(s);
    } else {
      let s = lines(canonical(b, next, i === 0 && head.slice(meta?.bom.length ?? 0) === ''));
      if (followed && !speech) s += eol;
      parts.push(s);
    }
  });
  parts.push(trailer);
  return parts.join('');
}

