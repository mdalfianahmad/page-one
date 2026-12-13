// The "Allow AI assistants" setting (US-100-AC1). Off by default: nothing listens until the writer turns it on.
export const ASSISTANT_ENABLED_SETTING = 'assistant.enabled';
export const ASSISTANT_SETTING_LABEL = 'Allow AI assistants';
export const ASSISTANT_SETTING_SECTION = 'AI assistants';

/** US-108-AC1: "Let AI write without asking", off by default: with it off every edit waits for Accept. */
export const ASSISTANT_DIRECT_SETTING = 'assistant.writeWithoutAsking';
export const ASSISTANT_DIRECT_LABEL = 'Let AI write without asking';

export const isEnabledValue = (v: unknown): v is boolean => typeof v === 'boolean';
