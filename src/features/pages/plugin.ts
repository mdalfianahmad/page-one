// The editor side of pages: page break markers as decorations, and the page position for the status bar.
// The plugin has no state of its own, so it can be given to an existing view as a view plugin.
import { Plugin, type EditorState } from 'prosemirror-state';
import type { Paper } from '../../core/model';
import { createPagination, type PaginationCache } from './pagination';

export interface PageStatus {
  current: number;
  total: number;
  paper: Paper;
}

export interface PagesHost {
  /** The paper size the script is laid out on. */
  paper(): Paper;
  /** Called after every view update with the cursor's page and the page count. */
  status?(s: PageStatus): void;
}

export function pageStatus(state: EditorState, cache: PaginationCache, paper: Paper): PageStatus {
  const p = cache.for(state.doc, paper);
  return { current: p.pageAt(state.selection.head), total: p.result.pages.length, paper };
}

export function pagesPlugin(host: PagesHost, cache: PaginationCache = createPagination()): Plugin {
  return new Plugin({
    props: {
      decorations: (state) => cache.for(state.doc, host.paper()).decorations,
    },
    view: (view) => {
      const report = () => host.status?.(pageStatus(view.state, cache, host.paper()));
      report();
      return { update: report };
    },
  });
}
