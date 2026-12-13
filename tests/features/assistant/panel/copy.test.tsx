// @vitest-environment jsdom
// US-100-AC5: the Claude Desktop and Claude Code snippets, each in a read-only field with a Copy button.
import { act, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { claudeCodeLine, claudeDesktopConfig } from '../../../../src/features/assistant/panel/snippet';
import { openLate, settle } from '../support';
import { panel, showPanel } from './support';

const WIN = 'C:\\Users\\A B\\AppData\\Local\\Page One\\page-one.exe';
const field = (name: string) => within(panel()).getByRole('textbox', { name }) as HTMLTextAreaElement;
const copy = async (name: string) => {
  await act(async () => within(panel()).getByRole('button', { name: `Copy ${name}` }).click());
  await settle();
};
const noticeTexts = (app: Awaited<ReturnType<typeof openLate>>) => app.ctx.notices.list().map((n) => n.text);

/** jsdom has neither a clipboard nor execCommand: both are stood in for, and record what they were given. */
function clipboard(opts: { write: 'ok' | 'denied' | 'absent'; exec: boolean }) {
  const written: string[] = [];
  const execs: { command: string; selected: string }[] = [];
  const writeText = vi.fn(async (t: string) => {
    if (opts.write === 'denied') throw new DOMException('denied', 'NotAllowedError');
    written.push(t);
  });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: opts.write === 'absent' ? undefined : { writeText } });
  Object.defineProperty(document, 'execCommand', {
    configurable: true,
    value: vi.fn((command: string) => {
      const el = document.activeElement as HTMLTextAreaElement;
      execs.push({ command, selected: el.value.slice(el.selectionStart, el.selectionEnd) });
      return opts.exec;
    }),
  });
  return { written, execs, writeText };
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
  Reflect.deleteProperty(document, 'execCommand');
});

describe('US-100-AC5 Copy', () => {
  test('US-100-AC5: with the setting on, both snippets are shown in read-only fields built from clientConfig(), and Copy places exactly that text, then "Copied"', async () => {
    const app = await openLate();
    app.platform.assistant.config = { command: WIN, args: ['--mcp'] };
    const c = clipboard({ write: 'ok', exec: false });
    await showPanel();
    const desktop = field('Claude Desktop configuration');
    const code = field('Claude Code command');
    expect(desktop.readOnly).toBe(true);
    expect(code.readOnly).toBe(true);
    expect(desktop.value).toBe(claudeDesktopConfig({ command: WIN, args: ['--mcp'] }));
    expect(JSON.parse(desktop.value).mcpServers['page-one']).toEqual({ command: WIN, args: ['--mcp'] });
    expect(code.value).toBe(claudeCodeLine({ command: WIN, args: ['--mcp'] }));

    await copy('Claude Desktop configuration');
    expect(c.written).toEqual([desktop.value]);
    expect(noticeTexts(app)).toContain('Copied');
    await copy('Claude Code command');
    expect(c.written).toEqual([desktop.value, `claude mcp add page-one -- "${WIN}" --mcp`]);
    expect(c.execs).toEqual([]);
  });

  test('US-100-AC5: when writeText is refused, Copy selects the read-only field and uses execCommand("copy"), then "Copied"', async () => {
    const app = await openLate();
    const c = clipboard({ write: 'denied', exec: true });
    await showPanel();
    await copy('Claude Code command');
    expect(c.writeText).toHaveBeenCalledTimes(1);
    expect(c.execs).toEqual([{ command: 'copy', selected: field('Claude Code command').value }]);
    expect(noticeTexts(app)).toContain('Copied');
  });

  test('US-100-AC5: when neither works, no "Copied" notice; an error notice says to copy by hand; the field stays selectable', async () => {
    const app = await openLate();
    const c = clipboard({ write: 'absent', exec: false });
    await showPanel();
    const before = field('Claude Desktop configuration').value;
    await copy('Claude Desktop configuration');
    expect(c.execs.map((e) => e.command)).toEqual(['copy']);
    expect(noticeTexts(app)).not.toContain('Copied');
    expect(app.ctx.notices.list().find((n) => n.key === 'assistant-copy')).toMatchObject({ tone: 'error', text: 'Copy did not work. Select the text and copy it by hand.' });
    expect(field('Claude Desktop configuration').value).toBe(before);
    expect(field('Claude Desktop configuration').disabled).toBe(false);
  });

  test('US-100-AC5: with the setting off the snippets are not shown and clientConfig is not needed', async () => {
    await openLate({ enabled: false });
    await showPanel();
    expect(within(panel()).queryByRole('textbox')).toBeNull();
  });
});
