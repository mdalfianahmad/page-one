// Suggestions from AI assistants (CONTRACTS.md 11.6, 11.8). Kept in memory only, for the open script.
import type { BeatStatus, Block, BlockId, TitleField } from '../../core/model';

export type SuggestionKind = 'scene_body' | 'new_scene' | 'scene_summary' | 'beat' | 'scene_heading' | 'title_page';

/** The title page keys `suggest_title_page` sets (US-060's six fields). */
export type TitleKey = 'Title' | 'Credit' | 'Author' | 'Source' | 'Copyright' | 'Contact';

export type Anchor =
  | { kind: 'scene'; id: BlockId; text: string } // the scene's text (11.6) when the suggestion was made
  | { kind: 'beat'; id: BlockId; text: string } // the beat's anchor text
  | { kind: 'end' } // suggest_beat at the end: never stale
  | { kind: 'title_page'; text: string }; // `write` of a document holding only the title page, when made

export type Suggestion = {
  /** 'a1', 'a2', … never reused in a session. */
  id: string;
  seq: number;
  source: 'ai_assistant';
  note: string;
  anchor: Anchor;
} & (
  | { kind: 'scene_body'; body: Block[]; bodyText: string }
  | { kind: 'new_scene'; where: 'after_scene' | 'in_beat'; heading: string; summary: string; body: Block[]; bodyText: string }
  | { kind: 'scene_summary'; summary: string }
  | { kind: 'beat'; title: string; description: string }
  | { kind: 'scene_heading'; heading: string }
  | { kind: 'title_page'; fields: (TitleField & { key: TitleKey })[] }
);

export type SuggestionStatus = 'pending' | 'stale';

export interface SuggestionItem {
  suggestion: Suggestion;
  status: SuggestionStatus;
  /** 'Replace body of scene 4', … */
  label: string;
  /** Plain text for the preview. */
  before: string;
  after: string;
}

export interface SuggestionsStore {
  /** Creation order. */
  items(): readonly SuggestionItem[];
  subscribe(listener: () => void): () => void;
  accept(id: string): 'accepted' | 'stale' | 'missing';
  reject(id: string): void;
  acceptAll(): { accepted: number; stale: number };
  clear(): void;
  /** US-108-AC7: edits applied at once ("Let AI write without asking"), in order; cleared with the store. */
  applied(): readonly AppliedItem[];
}

export interface AppliedItem {
  id: string;
  seq: number;
  kind: SuggestionKind;
  label: string;
}

export interface ScriptSummary {
  /** The title page's Title field, null when absent. */
  title: string | null;
  pageCount: number;
  wordCount: number;
  /** emptyBeatCount(doc).label */
  emptyBeats: string;
  /** Pending and stale. */
  pendingSuggestions: number;
  scenes: {
    id: string;
    number: number;
    heading: string;
    summary: string;
    storyline: string | null;
    /** US-113-AC6: the writer fixed this scene in place; do not move it. */
    fixed: boolean;
    beatId: string | null;
    page: number;
    /** formatEighths */
    length: string;
    hash: string;
  }[];
  beats: {
    id: string;
    number: number;
    title: string;
    description: string;
    status: BeatStatus;
    length: string;
    sceneIds: string[];
  }[];
}

export interface SuggestionInfo {
  id: string;
  kind: SuggestionKind;
  status: SuggestionStatus;
  label: string;
  sceneId: string | null;
  beatId: string | null;
  note: string;
}

export interface SuggestResult {
  suggestionId: string;
  /** 'applied' only with "Let AI write without asking" on (US-108). */
  status: 'pending' | 'applied';
}
