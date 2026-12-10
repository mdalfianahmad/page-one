// Joins pages to the Script view's editor: markers, the status bar, and the paper size of the open script.
import type { AppContext } from '../../app/types';
import type { Doc, Paper } from '../../core/model';
import type { ScriptEditor } from '../editor';
import { createPagination, type Pagination } from './pagination';
import { pagesPlugin, pageStatus, type PageStatus } from './plugin';
import { isPaper, PAPER_SETTING } from './settings';

export interface Pages {
  /** The paper size in use: the script's own choice, else the default from settings. */
  paper(): Paper;
  /** Records a paper size in the script (saved with it) and lays the script out again. */
  setPaper(paper: Paper): void;
  pagination(): Pagination;
  status(): PageStatus;
  destroy(): void;
}

let active: Pages | null = null;
/** Pages of the editor on screen, for menu commands. */
export const activePages = (): Pages | null => active;

/** Meta on the transaction that records a paper size: a change of the script that keeps every line. */
const PAPER_META = 'pageone-paper';

export function attachPages(editor: ScriptEditor, ctx: AppContext, onStatus: (s: PageStatus) => void): Pages {
  // The document the editor was loaded with (the open script). Its title page, paper, and scratchpad
  // are written with the editor's lines, so the paper choice is recorded there.
  let script: Doc | null = null;
  const load = editor.load;
  editor.load = (next) => {
    script = next;
    load(next);
  };
  const cache = createPagination();
  const paper = (): Paper => {
    const own = script?.paper;
    if (own) return own;
    const d = ctx.settings.get(PAPER_SETTING);
    return isPaper(d) ? d : 'letter';
  };
  const plugin = pagesPlugin({ paper, status: onStatus }, cache);
  const view = editor.view;
  view.setProps({ plugins: [...(view.props.plugins ?? []), plugin] });
  // A new default paper size reaches a script that has not chosen its own.
  const unsubscribe = ctx.settings.subscribe(() => view.setProps({}));

  const pages: Pages = {
    paper,
    setPaper(next) {
      if (!script || script.paper === next) return;
      script.paper = next;
      // The save path writes on a change of the document; this step changes no line, so nothing in the
      // text, the undo history, or the line ids moves.
      view.dispatch(view.state.tr.setDocAttribute(PAPER_META, next).setMeta('addToHistory', false));
    },
    pagination: () => cache.for(view.state.doc, paper()),
    status: () => pageStatus(view.state, cache, paper()),
    destroy() {
      unsubscribe();
      editor.load = load;
      if (active === pages) active = null;
    },
  };
  active = pages;
  return pages;
}
