// Builders let tests build documents without the Fountain reader.
import { newId } from './ids';
import type {
  ActBlock,
  BeatBlock,
  Block,
  Doc,
  ElementBlock,
  ElementType,
  Eol,
  Paper,
  RawBlock,
  Span,
  TitleField,
} from './types';

export type SpanInput = string | Span | Span[];

export interface DocOptions {
  titlePage?: TitleField[];
  paper?: Paper | null;
  scratchpad?: string;
  eol?: Eol;
}

function toSpans(input: SpanInput): Span[] {
  if (typeof input === 'string') return input === '' ? [] : [{ text: input }];
  return Array.isArray(input) ? input.map((s) => ({ ...s })) : [{ ...input }];
}

/** `doc(block, block, ...)` or `doc(options, block, ...)`. */
export function doc(...args: (Block | DocOptions)[]): Doc {
  let options: DocOptions = {};
  const first = args[0];
  if (first !== undefined && !('kind' in first)) {
    options = first;
    args = args.slice(1);
  }
  return {
    titlePage: options.titlePage ? options.titlePage.map((f) => ({ ...f })) : [],
    blocks: args as Block[],
    paper: options.paper ?? null,
    scratchpad: options.scratchpad ?? '',
    eol: options.eol ?? '\n',
    diagnostics: [],
  };
}

export function element(type: ElementType, text: SpanInput): ElementBlock {
  return { kind: 'element', id: newId(), type, spans: toSpans(text) };
}

export function heading(text: SpanInput, extra: { summary?: string; storyline?: string; fixed?: boolean } = {}): ElementBlock {
  const block = element('scene_heading', text);
  if (extra.summary !== undefined) block.summary = extra.summary;
  if (extra.storyline !== undefined) block.storyline = extra.storyline;
  if (extra.fixed) block.fixed = true;
  return block;
}

export const action = (text: SpanInput): ElementBlock => element('action', text);
export const character = (text: SpanInput): ElementBlock => element('character', text);
export const dialog = (text: SpanInput): ElementBlock => element('dialog', text);
export const parenthetical = (text: SpanInput): ElementBlock => element('parenthetical', text);
export const transition = (text: SpanInput): ElementBlock => element('transition', text);
export const shot = (text: SpanInput): ElementBlock => element('shot', text);
export const textElement = (text: SpanInput): ElementBlock => element('text', text);

/** A whole speech: character cue followed by dialog and parenthetical lines. `(…)` strings become parentheticals. */
export function speech(name: string, ...lines: string[]): ElementBlock[] {
  return [
    character(name),
    ...lines.map((l) => (/^\(.*\)$/.test(l) ? parenthetical(l) : dialog(l))),
  ];
}

export function beat(title: string, extra: { description?: string; done?: boolean } = {}): BeatBlock {
  return { kind: 'beat', id: newId(), title, description: extra.description ?? '', done: extra.done ?? false };
}

export function act(title: string): ActBlock {
  return { kind: 'act', id: newId(), title };
}

export function raw(text: string, reason: string): RawBlock {
  return { kind: 'raw', id: newId(), text, reason };
}

/** Plain text of an element's spans, without emphasis markers. */
export function plainText(block: ElementBlock): string {
  return block.spans.map((s) => s.text).join('');
}
