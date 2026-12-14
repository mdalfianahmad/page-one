// Derived story data (PRD: Derived story data; CONTRACTS.md: Derive). The only place scene numbers, lengths,
// beat statuses, and counts are computed (US-096-AC8). Pure functions of the document and its layout.
import { LINES_PER_PAGE } from '../constants';
import { plainText } from '../model';
import type { BeatInfo, BeatStatus, BlockId, Doc, ElementBlock, LayoutResult, SceneInfo } from '../model';

/** Eighths in one page. */
const EIGHTHS_PER_PAGE = 8;

interface SceneSpan {
  heading: ElementBlock;
  beatId: BlockId | null;
  blockIds: BlockId[];
}

const isHeading = (b: Doc['blocks'][number]): b is ElementBlock => b.kind === 'element' && b.type === 'scene_heading';

/**
 * Scenes from the document alone (US-096-AC1, AC2): a scene starts at each Scene Heading with text and ends
 * before the next Scene Heading, beat, or act. It belongs to the nearest beat above it, or to none.
 */
function sceneSpans(doc: Doc): SceneSpan[] {
  const out: SceneSpan[] = [];
  let current: SceneSpan | null = null;
  let beatId: BlockId | null = null;
  for (const block of doc.blocks) {
    if (block.kind === 'beat') {
      beatId = block.id;
      current = null;
    } else if (block.kind === 'act') {
      current = null;
    } else if (isHeading(block)) {
      current = plainText(block).trim() ? { heading: block, beatId, blockIds: [block.id] } : null;
      if (current) out.push(current);
    } else if (current) {
      current.blockIds.push(block.id);
    }
  }
  return out;
}

/** Body lines per block id, each blank line counted with the line that follows it (US-096-AC3). */
function linesPerBlock(layout: LayoutResult): Map<BlockId, number> {
  const counts = new Map<BlockId, number>();
  let pendingBlanks = 0;
  for (const page of layout.pages) {
    for (const line of page.lines) {
      if (line.kind === 'blank' || line.blockId === null) {
        pendingBlanks += 1;
        continue;
      }
      counts.set(line.blockId, (counts.get(line.blockId) ?? 0) + 1 + pendingBlanks);
      pendingBlanks = 0;
    }
  }
  return counts;
}

/** Page holding each block's first line. */
function firstPages(layout: LayoutResult): Map<BlockId, number> {
  const pages = new Map<BlockId, number>();
  for (const page of layout.pages) {
    for (const line of page.lines) {
      if (line.blockId !== null && !pages.has(line.blockId)) pages.set(line.blockId, page.number);
    }
  }
  return pages;
}

/** Lines to eighths of a page: nearest eighth, at least one. */
function toEighths(lines: number, linesPerPage: number): number {
  return Math.max(1, Math.round((lines / linesPerPage) * EIGHTHS_PER_PAGE));
}

export function scenes(doc: Doc, layout: LayoutResult): SceneInfo[] {
  const perBlock = linesPerBlock(layout);
  const pages = firstPages(layout);
  const linesPerPage = LINES_PER_PAGE[doc.paper ?? 'letter'];
  return sceneSpans(doc).map((span, i) => {
    const lines = span.blockIds.reduce((n, id) => n + (perBlock.get(id) ?? 0), 0);
    return {
      number: i + 1,
      id: span.heading.id,
      heading: plainText(span.heading),
      beatId: span.beatId,
      blockIds: span.blockIds,
      eighths: toEighths(lines, linesPerPage),
      page: pages.get(span.heading.id) ?? 1,
      summary: span.heading.summary ?? '',
      storyline: span.heading.storyline ?? null,
      fixed: span.heading.fixed === true,
    };
  });
}

function status(sceneCount: number, done: boolean): BeatStatus {
  if (sceneCount === 0) return 'no_scenes';
  return done ? 'done' : 'in_progress';
}

export function beats(doc: Doc, layout: LayoutResult): BeatInfo[] {
  const all = scenes(doc, layout);
  const out: BeatInfo[] = [];
  for (const block of doc.blocks) {
    if (block.kind !== 'beat') continue;
    const own = all.filter((s) => s.beatId === block.id);
    out.push({
      id: block.id,
      number: out.length + 1,
      title: block.title,
      description: block.description,
      status: status(own.length, block.done),
      sceneIds: own.map((s) => s.id),
      eighths: own.reduce((n, s) => n + s.eighths, 0),
    });
  }
  return out;
}

export function emptyBeatCount(doc: Doc): { empty: number; total: number; label: string } {
  const withScenes = new Set(sceneSpans(doc).map((s) => s.beatId));
  const beatIds = doc.blocks.filter((b) => b.kind === 'beat').map((b) => b.id);
  const empty = beatIds.filter((id) => !withScenes.has(id)).length;
  return { empty, total: beatIds.length, label: emptyBeatLabel(empty, beatIds.length) };
}

/**
 * US-096-AC5 wording, "<n> of <m> beats have no scenes yet", for two or more beats. With no beats there is
 * nothing to count ("No beats yet"); with one beat the noun and verb are singular.
 */
function emptyBeatLabel(empty: number, total: number): string {
  if (total === 0) return 'No beats yet';
  if (total === 1) return `${empty} of 1 beat has no scenes yet`;
  return `${empty} of ${total} beats have no scenes yet`;
}

/** Whitespace-separated words in script elements; summaries, beats, acts, notes, title page, scratchpad excluded. */
export function wordCount(doc: Doc): number {
  let n = 0;
  for (const block of doc.blocks) {
    if (block.kind !== 'element') continue;
    n += plainText(block).split(/\s+/).filter(Boolean).length;
  }
  return n;
}

/** Whole pages plus unreduced eighths: `1 4/8`, `6/8`, `2`. */
export function formatEighths(eighths: number): string {
  const whole = Math.floor(eighths / EIGHTHS_PER_PAGE);
  const rest = eighths % EIGHTHS_PER_PAGE;
  if (whole === 0) return `${rest}/8`;
  return rest === 0 ? `${whole}` : `${whole} ${rest}/8`;
}
