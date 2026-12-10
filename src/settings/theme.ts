// US-064-AC1: the theme, light, dark, or match-system. Match-system follows the operating system.
import type { SettingDef } from '../app/types';
import { isTheme, THEME_SETTING, type Theme } from '../features/theme';

const theme: SettingDef<Theme> = {
  key: THEME_SETTING,
  label: 'Theme',
  default: 'system',
  validate: isTheme,
  section: 'Appearance',
};

export default theme;
