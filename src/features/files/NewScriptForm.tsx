// The New script form (US-010-AC1): the beat source, then the system dialog for the name and folder.
// Shown on the start screen and in the File > New script… panel; both call the files controller.
// Once a script is created it opens in the Script view (US-010-AC4), from whichever view it was asked for.
import { useState } from 'react';
import { showView } from '../../app/showView';
import type { AppContext } from '../../app/types';
import { TEMPLATES } from '../templates';
import { filesFor } from './controller';

export function NewScriptForm({ ctx, onCreate, focusFirst }: { ctx: AppContext; onCreate?(): void; focusFirst?: boolean }) {
  const [source, setSource] = useState('free');
  return (
    <form
      className="start-form"
      aria-label="New script"
      onSubmit={(e) => {
        e.preventDefault();
        const files = filesFor(ctx);
        const before = files.state().path;
        void files.newScript(source).then(() => {
          onCreate?.();
          if (files.state().path !== before) showView('script');
        });
      }}
    >
      <fieldset>
        <legend className="section-label">Beats</legend>
        {TEMPLATES.map((t, i) => (
          <label key={t.id}>
            <input
              type="radio"
              name="beat-source"
              value={t.id}
              checked={source === t.id}
              autoFocus={focusFirst && i === 0}
              onChange={() => setSource(t.id)}
            />{' '}
            {t.label}
          </label>
        ))}
      </fieldset>
      <button type="submit" className="primary">Choose name and folder</button>
    </form>
  );
}
