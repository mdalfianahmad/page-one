import { useEffect, useState } from 'react';
import type { AppContext } from '../../app/types';
import { filesFor, type RecentEntry } from '../../features/files/controller';
import { fileName, folderOf } from '../../features/files/paths';
import { TEMPLATES } from '../../features/templates';

export function StartScreen({ ctx }: { ctx: AppContext }) {
  const files = filesFor(ctx);
  const [recent, setRecent] = useState<RecentEntry[]>([]);
  const [asking, setAsking] = useState(false);
  const [source, setSource] = useState('free');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    void files.recent().then((r) => live && setRecent(r));
    return () => void (live = false);
  }, [files, version]);
  return (
    <section className="view view-start" aria-label="Start">
      <div className="start-column">
        <div className="start-brand">
          <span className="mark" aria-hidden="true">1.</span>
          <h1 className="start-name">Page One</h1>
        </div>
        <div className="start-actions">
          <button type="button" className="primary" aria-expanded={asking} onClick={() => setAsking(true)}>
            New script
          </button>
          <button type="button" onClick={() => void files.openDialog()}>
            Open
          </button>
        </div>
        {asking && (
          <form className="start-form" aria-label="New script" onSubmit={(e) => (e.preventDefault(), void files.newScript(source))}>
            <fieldset>
              <legend className="section-label">Beats</legend>
              {TEMPLATES.map((t) => (
                <label key={t.id}>
                  <input type="radio" name="beat-source" value={t.id} checked={source === t.id} onChange={() => setSource(t.id)} /> {t.label}
                </label>
              ))}
            </fieldset>
            <button type="submit" className="primary">Choose name and folder</button>
          </form>
        )}
        <h2 className="section-label" id="recent-label">Recent</h2>
        <ul className="recent-list" aria-label="Recent scripts">
          {recent.map((r) => (
            <li key={r.path} className="recent-row">
              {r.missing ? (
                <>
                  <span className="recent-name">{fileName(r.path)}</span>
                  <span className="recent-missing">File not found</span>
                  <span className="recent-folder">{r.path}</span>
                  <button type="button" onClick={() => void files.removeRecent(r.path).then(() => setVersion((v) => v + 1))}>
                    Remove from recent
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="recent-open recent-name" onClick={() => void files.openRecent(r.path)}>
                    {fileName(r.path)}
                  </button>
                  <span className="recent-folder">{folderOf(r.path)}</span>
                </>
              )}
            </li>
          ))}
        </ul>
        {recent.length === 0 && <p className="recent-empty">No recent scripts</p>}
      </div>
    </section>
  );
}
