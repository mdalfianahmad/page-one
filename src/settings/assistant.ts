// US-100-AC1: "Allow AI assistants", off by default, remembered across launches.
import type { SettingDef } from '../app/types';
import {
  ASSISTANT_ENABLED_SETTING,
  ASSISTANT_SETTING_LABEL,
  ASSISTANT_SETTING_SECTION,
  isEnabledValue,
} from '../features/assistant/setting';

const assistantEnabled: SettingDef<boolean> = {
  key: ASSISTANT_ENABLED_SETTING,
  label: ASSISTANT_SETTING_LABEL,
  default: false,
  validate: isEnabledValue,
  section: ASSISTANT_SETTING_SECTION,
};

export default assistantEnabled;
