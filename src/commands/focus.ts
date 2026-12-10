// View menu: focus mode (US-062-AC1, US-063-AC1). The key itself is handled by the focus feature, so
// it works from the page; the menu shows it.
import type { CommandDef } from '../app/types';
import { activeFocus } from '../features/focus';

const focus: CommandDef = {
  id: 'focus.toggle',
  label: 'Focus mode',
  menu: 'view',
  order: 80,
  shortcut: 'Mod+Shift+F',
  enabled: () => activeFocus() !== null,
  run: () => activeFocus()?.toggle(),
};

export default focus;
