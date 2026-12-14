// Paragraph rules shared by the reader and by the writer's forcing decisions.
// Every pattern is anchored and linear: no nested quantifiers.

export type Shape =
  | { kind: 'raw'; reason: string }
  | { kind: 'act'; title: string }
  | { kind: 'beat'; title: string }
  | { kind: 'synopsis'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'transition'; text: string }
  | { kind: 'speech'; name: string }
  | { kind: 'action'; type: 'action' | 'shot' | 'text'; lines: string[]; possibleName: boolean };

export const REASON = {
  comment: 'comment',
  dual: 'dual dialogue',
  lyrics: 'lyrics',
  centred: 'centred text',
  pageBreak: 'forced page break',
  sceneNumber: 'scene number',
  deepSection: 'section level 3 or deeper',
  synopsis: 'synopsis not after a beat or scene heading',
  note: 'note not after a beat or scene heading',
  possibleName: 'possible character name not in capitals',
} as const;

const HEADING = /^(?:int\.\/ext|int\/ext|i\/e|int|ext|est)[. ]/i;
const FORCED_HEADING = /^\.[\p{L}\p{N}]/u;
const SCENE_NUMBER = /\s#[\p{L}\p{N}.-]+#$/u;
const PAGE_BREAK = /^={3,}$/;
const NOTE = /^\[\[[^\]]*\]\]$/;
const LOWER = /\p{Ll}/u;
const LETTER = /\p{L}/u;
const NAME = /^\p{L}[\p{L}\p{N}'’.\- ]*$/u;

export const isBlank = (s: string): boolean => s.trim() === '';
export const isUpper = (s: string): boolean => LETTER.test(s) && !LOWER.test(s);
export const isSynopsis = (s: string): boolean => s.startsWith('=') && !s.startsWith('===');
export const synopsisText = (s: string): string => s.slice(1).trim();
export const BEAT_DONE = /^\[\[\s*beat\s*:\s*done\s*\]\]$/i;
export const STORYLINE = /^\[\[\s*storyline\s*:([^\]]*)\]\]$/i;
/** US-113-AC4: a fixed scene's marker. */
export const FIXED = /^\[\[\s*fixed\s*\]\]$/i;

function characterName(t: string): boolean {
  const paren = t.indexOf('(');
  const name = paren === -1 ? t : t.slice(0, paren);
  return LETTER.test(name) && !LOWER.test(name);
}

function looksLikeName(t: string): boolean {
  const paren = t.indexOf('(');
  const name = (paren === -1 ? t : t.slice(0, paren)).trim();
  if (paren !== -1 && !/^\([^()]*\)$/.test(t.slice(paren).trim())) return false;
  if (name.length === 0 || name.length > 24 || name.split(/\s+/).length > 2) return false;
  return NAME.test(name) && /\p{L}$/u.test(name) && LOWER.test(t);
}

function actionShape(lines: string[], possibleName: boolean): Shape {
  const out = lines.slice();
  const last = out[out.length - 1]!.trimEnd();
  for (const type of ['shot', 'text'] as const) {
    const marker = `[[${type}]]`;
    if (last.endsWith(marker)) {
      out[out.length - 1] = last.slice(0, last.length - marker.length).trimEnd();
      return { kind: 'action', type, lines: out, possibleName };
    }
  }
  return { kind: 'action', type: 'action', lines: out, possibleName };
}

/** What a paragraph of non-blank lines (blank line or file start before it) reads as. */
export function classify(lines: string[]): Shape {
  const first = lines[0] ?? '';
  const t = first.trim();
  const single = lines.length === 1;
  if (first.startsWith('!')) return actionShape([first.slice(1), ...lines.slice(1)], false);
  if (t.startsWith('/*')) return { kind: 'raw', reason: REASON.comment };
  if (/^###/.test(first)) return { kind: 'raw', reason: REASON.deepSection };
  if (/^## /.test(first) || first === '##') return { kind: 'beat', title: first.slice(2).trim() };
  if (/^# /.test(first) || first === '#') return { kind: 'act', title: first.slice(1).trim() };
  if (PAGE_BREAK.test(t)) return { kind: 'raw', reason: REASON.pageBreak };
  if (isSynopsis(t)) return single ? { kind: 'synopsis', text: synopsisText(t) } : { kind: 'raw', reason: REASON.synopsis };
  if (t.startsWith('~')) return { kind: 'raw', reason: REASON.lyrics };
  if (t.startsWith('>') && t.endsWith('<')) return { kind: 'raw', reason: REASON.centred };
  if (single && NOTE.test(t)) return { kind: 'note', text: t };
  if (single) {
    if (FORCED_HEADING.test(first)) {
      return SCENE_NUMBER.test(t) ? { kind: 'raw', reason: REASON.sceneNumber } : { kind: 'heading', text: first.slice(1).trim() };
    }
    if (t.startsWith('>')) return { kind: 'transition', text: t.slice(1).trim() };
    if (first.startsWith('@')) return { kind: 'speech', name: first.slice(1).trim() };
    if (HEADING.test(t)) return SCENE_NUMBER.test(t) ? { kind: 'raw', reason: REASON.sceneNumber } : { kind: 'heading', text: t };
    if (isUpper(t) && t.endsWith('TO:')) return { kind: 'transition', text: t };
    return actionShape(lines, false);
  }
  if (first.startsWith('@')) return { kind: 'speech', name: first.slice(1).trim() };
  if (characterName(t)) {
    if (t.endsWith('^')) return { kind: 'raw', reason: REASON.dual };
    return { kind: 'speech', name: t };
  }
  return actionShape(lines, looksLikeName(t));
}

export const isParenthetical = (s: string): boolean => /^\(.*\)$/.test(s.trim());
