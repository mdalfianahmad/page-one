// US-061-AC2: the scratchpad panel's collapsed state and height, remembered across launches.
import type { SettingDef } from '../app/types';
import { isPanelState, PANEL_DEFAULT, SCRATCHPAD_PANEL_SETTING, type PanelState } from '../features/scratchpad/settings';

const scratchpadPanel: SettingDef<PanelState> = {
  key: SCRATCHPAD_PANEL_SETTING,
  label: 'Scratchpad panel',
  default: { ...PANEL_DEFAULT },
  validate: isPanelState,
  section: 'Script',
};

export default scratchpadPanel;
