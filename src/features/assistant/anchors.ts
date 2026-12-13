// Anchors and applying (CONTRACTS.md 11.6, 11.8). A scene's text is `write` of exactly its blocks, with no
// title page, no scratchpad, paper null, and the open document's line endings; a beat's is `write` of the
// beat alone. Scene and beat membership and numbers come from src/core/derive.
import { beats, scenes } from '../../core/derive';
import { write } from '../../core/fountain';
import { doc, heading as headingBlock, newId, type Block, type BlockId, type Doc, type ElementBlock, type LayoutResult, type TitleField } from '../../core/model';
import { withField } from '../../views/title/fields';
import type { Anchor, Suggestion } from './types';

/**
 * Which blocks form each scene and beat does not depend on page layout, so anchors are found with an empty
 * layout; only lengths and pages (which anchors never use) would need the real one.
 */
export const NO_LAYOUT: LayoutResult = { pages: [] };

/** A document of just these blocks, as 11.6 defines a scene's or beat's text. */
export function fragment(model: Doc, blocks: Block[]): Doc {
  return doc({ titlePage: [], scratchpad: '', paper: null, eol: model.eol }, ...blocks);
}

const byId = (model: Doc) => new Map(model.blocks.map((b) => [b.id, b] as const));

/** The scene's text now, or null when there is no such scene. */
export function sceneText(model: Doc, sceneId: BlockId, layout: LayoutResult): string | null {
  const scene = scenes(model, layout).find((s) => s.id === sceneId);
  if (!scene) return null;
  const all = byId(model);
  return write(fragment(model, scene.blockIds.map((id) => all.get(id)!)));
}

/** The beat's anchor text now, or null when there is no such beat. */
export function beatText(model: Doc, beatId: BlockId): string | null {
  const b = model.blocks.find((x) => x.kind === 'beat' && x.id === beatId);
  return b ? write(fragment(model, [b])) : null;
}

/** The title page as text: `write` of a document holding only the title page. */
export function titlePageText(model: Doc): string {
  return write(doc({ titlePage: model.titlePage, scratchpad: '', paper: null, eol: model.eol }));
}

/** The anchor's text in `model` now; null when the anchor is gone. The end of the script is always there. */
export function anchorText(model: Doc, anchor: Anchor): string | null {
  if (anchor.kind === 'end') return '';
  if (anchor.kind === 'title_page') return titlePageText(model);
  return anchor.kind === 'scene' ? sceneText(model, anchor.id, NO_LAYOUT) : beatText(model, anchor.id);
}

/** True while the anchor's text differs from the text recorded when the suggestion was made, or it is gone. */
export function isStale(model: Doc, s: Suggestion): boolean {
  if (s.anchor.kind === 'end') return false;
  return anchorText(model, s.anchor) !== s.anchor.text;
}

/** An edited block loses its source bytes and is written in canonical form. */
function withoutSrc<T extends Block>(b: T): T {
  const copy = { ...b };
  delete copy.src;
  return copy;
}

const fresh = (body: Block[]): Block[] => body.map((b) => ({ ...withoutSrc(b), id: newId() }));

/** The document with the suggestion applied; null when it is stale (anchor text differs or anchor gone). */
export function applySuggestion(model: Doc, s: Suggestion): Doc | null {
  if (isStale(model, s)) return null;
  const blocks = [...model.blocks];
  const at = (id: BlockId) => blocks.findIndex((b) => b.id === id);
  const sceneOf = (id: BlockId) => scenes(model, NO_LAYOUT).find((x) => x.id === id);
  switch (s.kind) {
    case 'scene_body': {
      const scene = sceneOf((s.anchor as { id: BlockId }).id)!;
      const first = at(scene.id);
      const last = at(scene.blockIds[scene.blockIds.length - 1]!);
      blocks.splice(first + 1, last - first, ...fresh(s.body));
      break;
    }
    case 'new_scene': {
      let insertAt: number;
      if (s.where === 'after_scene') {
        const scene = sceneOf((s.anchor as { id: BlockId }).id)!;
        insertAt = at(scene.blockIds[scene.blockIds.length - 1]!) + 1;
      } else {
        const beatId = (s.anchor as { id: BlockId }).id;
        const own = beats(model, NO_LAYOUT).find((b) => b.id === beatId)!.sceneIds;
        if (own.length === 0) insertAt = at(beatId) + 1;
        else {
          const lastScene = sceneOf(own[own.length - 1]!)!;
          insertAt = at(lastScene.blockIds[lastScene.blockIds.length - 1]!) + 1;
        }
      }
      const head = headingBlock(s.heading, s.summary ? { summary: s.summary } : {});
      blocks.splice(insertAt, 0, head, ...fresh(s.body));
      break;
    }
    case 'scene_summary': {
      const i = at((s.anchor as { id: BlockId }).id);
      const next = withoutSrc(blocks[i] as ElementBlock);
      if (s.summary) next.summary = s.summary;
      else delete next.summary;
      blocks[i] = next;
      break;
    }
    case 'scene_heading': {
      const i = at((s.anchor as { id: BlockId }).id);
      blocks[i] = { ...withoutSrc(blocks[i] as ElementBlock), spans: [{ text: s.heading }] };
      break;
    }
    case 'beat': {
      const insertAt = s.anchor.kind === 'beat' ? at(s.anchor.id) : blocks.length;
      blocks.splice(insertAt, 0, { kind: 'beat', id: newId(), title: s.title, description: s.description, done: false });
      break;
    }
    case 'title_page': {
      // As the Title Page view sets each field (US-060-AC4: an empty value removes the key).
      const titlePage = s.fields.reduce<TitleField[]>((page, f) => withField(page, f.key, f.value), model.titlePage);
      return { ...model, titlePage };
    }
  }
  return { ...model, blocks };
}
