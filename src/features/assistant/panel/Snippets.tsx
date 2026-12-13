// The Claude Desktop and Claude Code snippets (US-100-AC5): read-only fields, each with Copy.
import { useEffect, useRef, useState } from 'react';
import type { AppContext } from '../../../app/types';
import type { AssistantClientConfig } from '../../../platform/types';
import { copyText } from './clipboard';
import { claudeCodeLine, claudeDesktopConfig } from './snippet';
import { PANEL_TEXT } from './text';

function Snippet({ ctx, id, title, name, text, rows }: { ctx: AppContext; id: string; title: string; name: string; text: string; rows: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="assistant-snippet">
      <label htmlFor={id}>{title}</label>
      <textarea id={id} ref={ref} readOnly rows={rows} value={text} aria-label={name} spellCheck={false} />
      <button
        type="button"
        className="secondary"
        aria-label={`${PANEL_TEXT.copy} ${name}`}
        onClick={() =>
          void copyText(text, ref.current).then((done) =>
            ctx.notices.show(done ? { key: 'assistant-copy', text: PANEL_TEXT.copied } : { key: 'assistant-copy', tone: 'error', text: PANEL_TEXT.copyFailed }),
          )
        }
      >
        {PANEL_TEXT.copy}
      </button>
    </div>
  );
}

export function Snippets({ ctx }: { ctx: AppContext }) {
  const [config, setConfig] = useState<AssistantClientConfig | null>(null);
  useEffect(() => {
    let live = true;
    void ctx.platform.assistant.clientConfig().then((c) => live && setConfig(c), () => undefined);
    return () => {
      live = false;
    };
  }, [ctx]);
  if (!config) return null;
  return (
    <>
      <Snippet ctx={ctx} id="assistant-desktop" title="Claude Desktop" name="Claude Desktop configuration" text={claudeDesktopConfig(config)} rows={8} />
      <Snippet ctx={ctx} id="assistant-code" title="Claude Code" name="Claude Code command" text={claudeCodeLine(config)} rows={3} />
    </>
  );
}
