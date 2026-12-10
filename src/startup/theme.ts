// US-064-AC1: the chosen theme applies at launch, on every view, and whenever the setting changes.
import type { StartupDef } from '../app/types';
import { applyTheme, isTheme, THEME_SETTING } from '../features/theme';

const theme: StartupDef = {
  name: 'theme',
  start(ctx) {
    const apply = () => {
      const t = ctx.settings.get(THEME_SETTING);
      applyTheme(isTheme(t) ? t : 'system');
    };
    apply();
    return ctx.settings.subscribe(apply);
  },
};

export default theme;
