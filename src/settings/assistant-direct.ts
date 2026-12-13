// US-108-AC1: "Let AI write without asking", off by default, remembered across launches.
import type { SettingDef } from '../app/types';
import {
  ASSISTANT_DIRECT_LABEL,
  ASSISTANT_DIRECT_SETTING,
  ASSISTANT_SETTING_SECTION,
  isEnabledValue,
} from '../features/assistant/setting';

const assistantDirect: SettingDef<boolean> = {
  key: ASSISTANT_DIRECT_SETTING,
  label: ASSISTANT_DIRECT_LABEL,
  default: false,
  validate: isEnabledValue,
  section: ASSISTANT_SETTING_SECTION,
};

export default assistantDirect;
