// The CONNECTION section (US-100-AC4): the "Allow AI assistants" switch and the native side's state.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AppContext } from '../../../app/types';
import type { AssistantStatus } from '../../../platform/types';
import { ASSISTANT_ENABLED_SETTING, ASSISTANT_SETTING_LABEL } from '../setting';
import { ASSISTANT_SETTING_DESCRIPTION } from '../text';
import { Snippets } from './Snippets';
import { connectionState, PANEL_TEXT } from './text';

export function Connection({ ctx }: { ctx: AppContext }) {
  const driver = ctx.platform.assistant;
  const on = useSyncExternalStore(ctx.settings.subscribe, () => ctx.settings.get(ASSISTANT_ENABLED_SETTING) === true);
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  useEffect(() => {
    let live = true;
    const stop = driver.onStatus((s) => live && setStatus(s));
    void driver.status().then((s) => live && setStatus((cur) => cur ?? s), () => undefined);
    return () => {
      live = false;
      stop();
    };
  }, [driver]);

  return (
    <section className="assistant-section" aria-labelledby="assistant-connection-label">
      <h3 id="assistant-connection-label" className="section-label">
        {PANEL_TEXT.connection}
      </h3>
      <div className="assistant-switch">
        <button
          type="button"
          role="switch"
          id="assistant-switch"
          aria-checked={on}
          aria-labelledby="assistant-switch-label"
          aria-describedby="assistant-switch-description"
          // The setting drives listening (startup, US-100-AC2); the panel only changes the setting.
          onClick={() => void ctx.settings.set(ASSISTANT_ENABLED_SETTING, !on)}
        />
        <label id="assistant-switch-label" htmlFor="assistant-switch">
          {ASSISTANT_SETTING_LABEL}
        </label>
      </div>
      {/* US-100-AC8: always shown, on or off, directly under the switch (M2's exported text). */}
      <p id="assistant-switch-description" className="assistant-hint">
        {ASSISTANT_SETTING_DESCRIPTION}
      </p>
      <p className="assistant-state" data-testid="assistant-state">
        {connectionState(on, status)}
      </p>
      {on && <Snippets ctx={ctx} />}
    </section>
  );
}
