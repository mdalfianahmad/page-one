import { useEffect, useState } from 'react';
import type { AppContext } from '../../app/types';
import { filesFor, type RecentEntry } from '../../features/files/controller';
import { fileName, folderOf } from '../../features/files/paths';

export function StartScreen({ ctx }: { ctx: AppContext }) {
  const files = filesFor(ctx);
  const [recent, setRecent] = useState<RecentEntry[]>([]);
  useEffect(() => {
    let live = true;
    void files.recent().then((r) => live && setRecent(r));
    return () => void (live = false);
  }, [files]);
  return (
    <section className="view view-start" aria-label="Start">
      <div className="start-column">
        <div className="start-brand">
          <span className="mark" aria-hidden="true">1.</span>
          <h1 className="start-name">Page One</h1>
        </div>
        <div className="start-actions">
          <button type="button" className="primary">New script</button>
          <button type="button">Open</button>
        </div>
        <h2 className="section-label" id="recent-label">Recent</h2>
        <ul className="recent-list" aria-label="Recent scripts">
          {recent.map((r) => (
            <li key={r.path} className="recent-row">
              <span className="recent-name">{fileName(r.path)}</span>
              <span className="recent-folder">{folderOf(r.path)}</span>
            </li>
          ))}
        </ul>
        {recent.length === 0 && <p className="recent-empty">No recent scripts</p>}
      </div>
    </section>
  );
}
