// The "Allow AI assistants" setting (US-100-AC1). Off by default: nothing listens until the writer turns it on.
export const ASSISTANT_ENABLED_SETTING = 'assistant.enabled';
export const ASSISTANT_SETTING_LABEL = 'Allow AI assistants';
export const ASSISTANT_SETTING_SECTION = 'AI assistants';

export const isEnabledValue = (v: unknown): v is boolean => typeof v === 'boolean';
