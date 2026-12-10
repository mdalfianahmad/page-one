// What the autocomplete list offers for the line being typed. Pure: the document is the only source.
// Scene headings (locations and times of day) are read through src/core/derive; names and shots are read
// from the document's own Character and Shot lines each time. Nothing is kept between calls.
import { scenes } from '../../core/derive';
import { plainText, type BlockId, type Doc, type ElementType, type LayoutResult } from '../../core/model';

/** US-025-AC7: the fixed transitions, in this order. */
export const TRANSITION_VALUES: readonly string[] = ['CUT TO:', 'DISSOLVE TO:', 'SMASH CUT TO:', 'MATCH CUT TO:', 'FADE IN:', 'FADE OUT.', 'FADE TO BLACK.'];
/** US-025-AC7: the fixed times of day, offered after those already used in the script. */
export const TIMES_OF_DAY: readonly string[] = ['DAY', 'NIGHT', 'MORNING', 'EVENING', 'LATER', 'CONTINUOUS'];
/** Scene heading openings (US-025-AC2). */
export const HEADING_PREFIXES: readonly string[] = ['INT.', 'EXT.', 'INT./EXT.', 'EXT./INT.'];

/** Elements that have a list (US-025-AC5: never Action, Dialog, Parenthetical, or Text). A set, looked up by membership. */
export const AUTOCOMPLETE_ELEMENTS: ReadonlySet<ElementType> = new Set<ElementType>(['character', 'scene_heading', 'shot', 'transition']);

export type PartKind = 'name' | 'prefix' | 'location' | 'time' | 'transition' | 'shot';

/** The part of the line the list completes: from `from` (a character offset in the line) to the line's end. */
export interface Part {
  kind: PartKind;
  from: number;
  query: string;
}

const PREFIX = /^(INT\.\/EXT\.|EXT\.\/INT\.|INT\.|EXT\.|I\/E\.?)\s+/i;
const TIME_SEP = ' - ';

/** The part being typed in a line of `type` whose text is `text`, with the cursor at its end. */
export function partAt(type: ElementType, text: string): Part | null {
  if (!AUTOCOMPLETE_ELEMENTS.has(type)) return null;
  if (type === 'character') return { kind: 'name', from: 0, query: text };
  if (type === 'transition') return { kind: 'transition', from: 0, query: text };
  if (type === 'shot') return { kind: 'shot', from: 0, query: text };
  const m = PREFIX.exec(text);
  if (!m) return { kind: 'prefix', from: 0, query: text };
  const sep = text.lastIndexOf(TIME_SEP);
  if (sep >= m[0].length - 1) return { kind: 'time', from: sep + TIME_SEP.length, query: text.slice(sep + TIME_SEP.length) };
  return { kind: 'location', from: m[0].length, query: text.slice(m[0].length) };
}

/** Text the list inserts for `value`, and whether it finishes the line. */
export function acceptText(kind: PartKind, value: string): { text: string; completes: boolean } {
  if (kind === 'prefix') return { text: `${value} `, completes: false };
  if (kind === 'location') return { text: `${value}${TIME_SEP}`, completes: false };
  return { text: value, completes: true };
}

/** A Character line's name: without its extension `(V.O.)`, the dual-dialogue `^`, or a forcing `@`. */
export function nameOf(text: string): string {
  const paren = text.indexOf('(');
  return (paren === -1 ? text : text.slice(0, paren)).replace(/\^\s*$/, '').replace(/^@/, '').trim().toUpperCase();
}

/** A scene heading split into its location and time of day. */
export function headingParts(heading: string): { location: string; time: string | null } {
  const rest = heading.replace(PREFIX, '').trim();
  const sep = rest.lastIndexOf(TIME_SEP);
  if (sep === -1) return { location: rest.toUpperCase(), time: null };
  return { location: rest.slice(0, sep).trim().toUpperCase(), time: rest.slice(sep + TIME_SEP.length).trim().toUpperCase() };
}

const unique = (values: string[]): string[] => [...new Set(values.filter((v) => v.length > 0))];

/** Values of lines of `type`, most used first (ties in document order), leaving out the lines in `exclude`. */
function lineValues(d: Doc, type: ElementType, exclude: ReadonlySet<BlockId>, value: (text: string) => string): string[] {
  const counts = new Map<string, number>();
  for (const b of d.blocks) {
    if (b.kind !== 'element' || b.type !== type || exclude.has(b.id)) continue;
    const v = value(plainText(b));
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

export interface Sources {
  doc: Doc;
  layout: LayoutResult;
  /** Lines that are not offered: the line being typed and lines left part-typed (US-025-AC6). */
  exclude: ReadonlySet<BlockId>;
}

/** Every value the list may offer for a part of this kind, in list order. */
export function candidates(kind: PartKind, src: Sources): string[] {
  switch (kind) {
    case 'prefix':
      return [...HEADING_PREFIXES];
    case 'transition':
      return [...TRANSITION_VALUES];
    case 'name':
      return lineValues(src.doc, 'character', src.exclude, nameOf);
    case 'shot':
      return lineValues(src.doc, 'shot', src.exclude, (t) => t.trim().toUpperCase());
    case 'location':
    case 'time': {
      const parts = scenes(src.doc, src.layout)
        .filter((s) => !src.exclude.has(s.id))
        .map((s) => headingParts(s.heading));
      if (kind === 'location') return unique(parts.map((p) => p.location));
      return unique([...parts.map((p) => p.time ?? ''), ...TIMES_OF_DAY]);
    }
  }
}

/** The list for the line being typed; empty when no list should show. */
export function suggest(type: ElementType, text: string, src: Sources): { part: Part; items: string[] } | null {
  const part = partAt(type, text);
  if (!part) return null;
  const query = part.query.toUpperCase();
  // Only a time of day is offered before anything is typed; every other list waits for a first character.
  if (!query && part.kind !== 'time') return null;
  const items = candidates(part.kind, src).filter((v) => v.startsWith(query));
  return items.length ? { part, items } : null;
}
