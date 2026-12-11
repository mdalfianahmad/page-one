import { useEffect, useState } from 'react';
import type { AppContext } from '../../app/types';
import { filesFor, type RecentEntry } from '../../features/files/controller';
import { fileName, folderOf } from '../../features/files/paths';
import { NewScriptForm } from '../../features/files/NewScriptForm';

/** `view` names the switcher view shown in place of this screen while no script is open (see NoScript.tsx). */
export function StartScreen({ ctx, view }: { ctx: AppContext; view?: string }) {
  const files = filesFor(ctx);
  const [recent, setRecent] = useState<RecentEntry[]>([]);
  const [asking, setAsking] = useState(false);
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
        {view !== undefined && (
          <div className="start-no-script">
            <h2 className="start-no-script-title">No script open</h2>
            <p className="start-no-script-text">{`Create a new script or open one to see its ${view.toLowerCase()}.`}</p>
          </div>
        )}
        <div className="start-actions">
          <button type="button" className="primary" aria-expanded={asking} onClick={() => setAsking(true)}>
            New script
          </button>
          <button type="button" onClick={() => void files.openDialog()}>
            Open
          </button>
        </div>
        {asking && <NewScriptForm ctx={ctx} />}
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
