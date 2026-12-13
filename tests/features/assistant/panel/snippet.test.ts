// US-100-AC5: the Claude Desktop JSON and the Claude Code line, built from exactly the path clientConfig() returns.
import { describe, expect, test } from 'vitest';
import { claudeCodeLine, claudeDesktopConfig } from '../../../../src/features/assistant/panel/snippet';

const MAC = '/Applications/Page One.app/Contents/MacOS/page-one';
const WIN = 'C:\\Users\\A B\\AppData\\Local\\Page One\\page-one.exe';

describe('US-100-AC5 snippets', () => {
  test('US-100-AC5: the Claude Desktop JSON parses to {"mcpServers": {"page-one": {"command": <path>, "args": ["--mcp"]}}} with a macOS path', () => {
    const text = claudeDesktopConfig({ command: MAC, args: ['--mcp'] });
    expect(JSON.parse(text)).toEqual({ mcpServers: { 'page-one': { command: MAC, args: ['--mcp'] } } });
    expect(text).toBe(JSON.stringify({ mcpServers: { 'page-one': { command: MAC, args: ['--mcp'] } } }, null, 2));
  });

  test('US-100-AC5: a Windows path with spaces and backslashes is escaped in the JSON and parses back to exactly that path', () => {
    const text = claudeDesktopConfig({ command: WIN, args: ['--mcp'] });
    expect(text).toContain('"command": "C:\\\\Users\\\\A B\\\\AppData\\\\Local\\\\Page One\\\\page-one.exe"');
    expect(JSON.parse(text).mcpServers['page-one'].command).toBe(WIN);
    expect(JSON.parse(text).mcpServers['page-one'].args).toEqual(['--mcp']);
  });

  test('US-100-AC5: the Claude Code line is claude mcp add page-one -- "<path>" --mcp, path unchanged', () => {
    expect(claudeCodeLine({ command: MAC, args: ['--mcp'] })).toBe('claude mcp add page-one -- "/Applications/Page One.app/Contents/MacOS/page-one" --mcp');
    expect(claudeCodeLine({ command: WIN, args: ['--mcp'] })).toBe('claude mcp add page-one -- "C:\\Users\\A B\\AppData\\Local\\Page One\\page-one.exe" --mcp');
  });
});
