// US-104-AC7: each new suggestion shows or replaces the notice `assistant-suggestions`, with a Review action
// that opens the panel. The notice never takes focus (US-094-AC1); only Review, a writer action, moves it.
import { useEffect } from 'react';
import type { NoticeStore } from '../../../ui/notices/store';
import type { SuggestionsStore } from '../types';
import { openAssistantPanel } from './open';
import { PANEL_TEXT } from './text';

export const SUGGESTIONS_NOTICE_KEY = 'assistant-suggestions';
export const APPLIED_NOTICE_KEY = 'assistant-applied';

export function useSuggestionsNotice(store: SuggestionsStore, notices: NoticeStore): void {
  useEffect(() => {
    const newest = () => store.items().reduce((m, i) => Math.max(m, i.suggestion.seq), 0);
    let seen = newest();
    return store.subscribe(() => {
      const now = newest();
      if (now <= seen) return; // a removal or a status change, not a new suggestion
      seen = now;
      notices.show({
        key: SUGGESTIONS_NOTICE_KEY,
        text: PANEL_TEXT.arrived(store.items().length),
        action: { label: PANEL_TEXT.review, run: openAssistantPanel },
      });
    });
  }, [store, notices]);
}

/** US-108-AC7: each edit applied at once shows or replaces the notice `assistant-applied`, with Review. */
export function useAppliedNotice(store: SuggestionsStore, notices: NoticeStore): void {
  useEffect(() => {
    const newest = () => store.applied().reduce((m, i) => Math.max(m, i.seq), 0);
    let seen = newest();
    return store.subscribe(() => {
      const now = newest();
      if (now <= seen) return;
      seen = now;
      notices.show({
        key: APPLIED_NOTICE_KEY,
        text: PANEL_TEXT.appliedNotice(store.applied().length),
        action: { label: PANEL_TEXT.review, run: openAssistantPanel },
      });
    });
  }, [store, notices]);
}
