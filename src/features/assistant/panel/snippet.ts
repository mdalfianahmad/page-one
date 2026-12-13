// The configuration snippets (US-100-AC5), built from exactly the path `assistant.clientConfig()` returns.
import type { AssistantClientConfig } from '../../../platform/types';

/** Claude Desktop: `{"mcpServers": {"page-one": {"command": <path>, "args": ["--mcp"]}}}`. JSON.stringify escapes Windows backslashes. */
export function claudeDesktopConfig(config: AssistantClientConfig): string {
  return JSON.stringify({ mcpServers: { 'page-one': { command: config.command, args: ['--mcp'] } } }, null, 2);
}

/** Claude Code: `claude mcp add page-one -- "<path>" --mcp`. */
export function claudeCodeLine(config: AssistantClientConfig): string {
  return `claude mcp add page-one -- "${config.command}" --mcp`;
}
