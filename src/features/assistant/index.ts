// AI assistants (PRD: AI assistants (MCP); CONTRACTS.md 11.8): the webview side.
export { ASSISTANT_DIRECT_DESCRIPTION, ASSISTANT_SETTING_DESCRIPTION } from './text';
export { ASSISTANT_DIRECT_SETTING, ASSISTANT_ENABLED_SETTING } from './setting';
export { suggestionsFor } from './store';
export { applySuggestion, sceneText } from './anchors';
export { handleAssistantRequest } from './handler';
export * from './limits';
export type * from './types';
export { AssistantPanel, openAssistantPanel } from './panel';
