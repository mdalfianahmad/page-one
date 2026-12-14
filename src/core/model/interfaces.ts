// Module interfaces shared across sessions (PRD: Shared contracts; CONTRACTS.md).
// Types only: implementations live in src/core/fountain, src/core/layout, src/core/sync, src/core/derive.
import type { BlockId, Doc, ElementType, Paper, Span } from './types';

// ---- Fountain (src/core/fountain) -------------------------------------------------
export interface EncodingError {
  kind: 'encoding_error';
  /** Byte offset of the first invalid UTF-8 sequence. */
  offset: number;
  message: string;
}
/** read(input): Doc | EncodingError. Never throws. Bytes are decoded as strict UTF-8 (a leading BOM is kept in src). */
export type FountainRead = (input: string | Uint8Array) => Doc | EncodingError;
/** write(doc): text. Unedited blocks are written byte-for-byte from `src`. */
export type FountainWrite = (doc: Doc) => string;

export function isEncodingError(value: Doc | EncodingError): value is EncodingError {
  return (value as EncodingError).kind === 'encoding_error';
}

// ---- Layout (src/core/layout) -----------------------------------------------------
export type LineKind = ElementType | 'blank' | 'more' | 'contd';

export interface LayoutLine {
  /** The block the line belongs to; null for blank lines between elements. */
  blockId: BlockId | null;
  kind: LineKind;
  /** Left margin in characters from the page edge. */
  col: number;
  /** Plain text of the line, emphasis markers removed. */
  text: string;
  /** Emphasis runs; their texts concatenate to `text`. */
  spans: Span[];
}

export interface LayoutPage {
  /** 1-based. Page 1 shows no number; later pages show `<number>.` at top right. */
  number: number;
  /** Body lines only; at most 52 (letter) or 56 (a4). */
  lines: LayoutLine[];
}

export interface LayoutResult {
  pages: LayoutPage[];
}

export interface LayoutOptions {
  paper: Paper;
}

export type Layout = (doc: Doc, options: LayoutOptions) => LayoutResult;

// ---- Merge (src/core/sync) --------------------------------------------------------
export interface MergeConflict {
  /** Our version of the paragraph that lost, exact text including its trailing blank lines. */
  ours: string;
}

export interface MergeResult {
  text: string;
  conflicts: MergeConflict[];
}

/** Three-way paragraph merge. Theirs wins a conflict. Line ending style of `base` is preserved. */
export type Merge3 = (base: string, ours: string, theirs: string) => MergeResult;

// ---- Derive (src/core/derive) -----------------------------------------------------
export type BeatStatus = 'no_scenes' | 'in_progress' | 'done';

/** Length in eighths of a page, minimum 1 for a scene. Display: `1 4/8`, `6/8`. */
export type Eighths = number;

export interface SceneInfo {
  /** 1-based, document order. */
  number: number;
  /** Id of the scene heading block. */
  id: BlockId;
  heading: string;
  /** Id of the beat the scene belongs to, or null when Unassigned. */
  beatId: BlockId | null;
  /** Ids of every block in the scene, heading first. */
  blockIds: BlockId[];
  eighths: Eighths;
  /** Page holding the heading line. */
  page: number;
  summary: string;
  storyline: string | null;
  /** US-113: the scene is fixed in place. */
  fixed: boolean;
}

export interface BeatInfo {
  id: BlockId;
  /** 1-based, document order. */
  number: number;
  title: string;
  description: string;
  status: BeatStatus;
  sceneIds: BlockId[];
  eighths: Eighths;
}

export type ScenesFn = (doc: Doc, layout: LayoutResult) => SceneInfo[];
export type BeatsFn = (doc: Doc, layout: LayoutResult) => BeatInfo[];
export type EmptyBeatCountFn = (doc: Doc) => { empty: number; total: number; label: string };
export type WordCountFn = (doc: Doc) => number;
