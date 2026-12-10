// View menu: the theme (US-064-AC1). The choice is saved in settings.
import type { CommandDef } from '../app/types';
import { THEME_LABELS, THEME_SETTING, THEMES } from '../features/theme';

const themeCommands: CommandDef[] = THEMES.map((t, i) => ({
  id: `theme.${t}`,
  label: `Theme: ${THEME_LABELS[t]}`,
  menu: 'view',
  order: 70 + i,
  run: (ctx) => ctx.settings.set(THEME_SETTING, t),
}));

export default themeCommands;
