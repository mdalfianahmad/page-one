// Themes (US-064): light, dark, and match-system. The choice is a setting; the stylesheets read it from
// `data-theme` on the root element (app.css for light and dark, theme.css for match-system).
import './theme.css';

export const THEME_SETTING = 'view.theme';
export const THEMES = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_LABELS: Record<Theme, string> = { light: 'Light', dark: 'Dark', system: 'Match system' };

export const isTheme = (v: unknown): v is Theme => typeof v === 'string' && (THEMES as readonly string[]).includes(v);

/** Applies a theme to the whole window. */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  if (root.dataset.theme !== theme) root.dataset.theme = theme;
}
