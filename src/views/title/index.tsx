// The Title Page view (US-060): the six fields on the left, a live preview of the page on the right.
// It edits the open script through a script editor of its own that is never shown, as the Outline view
// does, so the title page is saved with the script.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AppContext, ViewDef } from '../../app/types';
import { createScriptEditor } from '../../features/editor';
import { filesFor } from '../../features/files/controller';
import { FIELDS, valueOf } from './fields';
import { attachTitlePage, type TitlePageStore } from './store';
import { needsScript } from '../start/NoScript';
import './title.css';

const NONE = () => () => {};
const EMPTY: never[] = [];

function TitlePageView({ ctx }: { ctx: AppContext }) {
  const mount = useRef<HTMLDivElement>(null);
  const [store, setStore] = useState<TitlePageStore | null>(null);
  useEffect(() => {
    const editor = createScriptEditor(mount.current!, { toolbar: document.createElement('div'), hints: document.createElement('div') });
    const s = attachTitlePage(editor);
    filesFor(ctx).attach(editor);
    setStore(s);
    return () => {
      setStore(null);
      s.destroy();
      editor.destroy();
    };
  }, [ctx]);
  // The files controller also announces a title page set from elsewhere (an AI assistant's edit, US-109-AC6),
  // so the fields show it at once and the writer's next keystroke keeps it.
  const subscribe = useCallback(
    (listener: () => void) => {
      const fromStore = (store?.subscribe ?? NONE)(listener);
      const fromFiles = filesFor(ctx).subscribe(listener);
      return () => {
        fromStore();
        fromFiles();
      };
    },
    [store, ctx],
  );
  const fields = useSyncExternalStore(subscribe, () => store?.fields() ?? null);
  const page = fields ?? EMPTY;
  const value = (key: string) => valueOf(page, key);
  const has = (key: string) => value(key) !== '';
  /** One field in the preview; an empty field is left out (US-060-AC4). */
  const line = (key: string, className?: string, testId?: string, prefix = '') =>
    has(key) ? (
      <div className={className} data-testid={testId} data-field={key}>
        {prefix + value(key)}
      </div>
    ) : null;
  return (
    <section className="view view-title-page" aria-label="Title Page">
      <aside className="title-form-panel">
        <h1 className="title-heading">Title page</h1>
        <p className="title-hint">Exports as the first page of the PDF. Empty fields are left out.</p>
        <form className="title-form" aria-label="Title page details" onSubmit={(e) => e.preventDefault()}>
          {FIELDS.map((f) => {
            const id = `title-field-${f.key.toLowerCase()}`;
            const props = {
              id,
              value: value(f.key),
              disabled: fields === null,
              spellCheck: false,
              onChange: (e: { target: { value: string } }) => store?.set(f.key, e.target.value),
            };
            return (
              <div className="title-field" key={f.key}>
                <label htmlFor={id}>{f.label}</label>
                {f.multiline ? <textarea rows={3} {...props} /> : <input type="text" {...props} />}
              </div>
            );
          })}
        </form>
      </aside>
      <div className="title-preview-scroll">
        <section className="page title-preview" aria-label="Title page preview">
          <div className="title-preview-main">
            {line('Title', 'title-preview-title', 'preview-title')}
            {(has('Credit') || has('Author')) && (
              <div className="title-preview-byline">
                {line('Credit')}
                {line('Author')}
              </div>
            )}
            {line('Source', undefined, undefined, 'Based on ')}
          </div>
          <div className="title-preview-foot">
            {line('Contact', 'title-preview-contact', 'preview-contact')}
            {line('Copyright')}
          </div>
        </section>
      </div>
      <div className="title-editor" ref={mount} hidden aria-hidden="true" />
    </section>
  );
}

const view: ViewDef = { id: 'title', label: 'Title Page', order: 30, inSwitcher: true, Component: needsScript(TitlePageView, 'Title Page') };
export default view;
