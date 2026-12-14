// Document model (PRD: Shared contracts). The single in-memory form every module uses.

export type ElementType =
  | 'scene_heading'
  | 'action'
  | 'character'
  | 'dialog'
  | 'parenthetical'
  | 'transition'
  | 'shot'
  | 'text';

export const ELEMENT_TYPES: readonly ElementType[] = [
  'scene_heading',
  'action',
  'character',
  'dialog',
  'parenthetical',
  'transition',
  'shot',
  'text',
];

export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

/** The exact source bytes a block was read from, including trailing blank lines. Removed on edit. */
export interface Source {
  text: string;
}

export type BlockId = string;

export interface ActBlock {
  kind: 'act';
  id: BlockId;
  title: string;
  src?: Source;
}

export interface BeatBlock {
  kind: 'beat';
  id: BlockId;
  title: string;
  description: string;
  done: boolean;
  src?: Source;
}

export interface ElementBlock {
  kind: 'element';
  id: BlockId;
  type: ElementType;
  spans: Span[];
  /** Only when type is 'scene_heading'. */
  summary?: string;
  /** Only when type is 'scene_heading'. */
  storyline?: string;
  /** Only when type is 'scene_heading': the scene is fixed in place (US-113). True or absent. */
  fixed?: boolean;
  src?: Source;
}

export interface RawBlock {
  kind: 'raw';
  id: BlockId;
  text: string;
  reason: string;
  src?: Source;
}

export type Block = ActBlock | BeatBlock | ElementBlock | RawBlock;

export interface TitleField {
  key: string;
  value: string;
}

export interface Diagnostic {
  /** 1-based line number in the source file. */
  line: number;
  reason: string;
}

export type Paper = 'letter' | 'a4';
export type Eol = '\n' | '\r\n';

export interface Doc {
  titlePage: TitleField[];
  blocks: Block[];
  paper: Paper | null;
  scratchpad: string;
  eol: Eol;
  diagnostics: Diagnostic[];
}
