// US-043-AC3: the paper size a new script is laid out on, until the script records its own choice.
import type { SettingDef } from '../app/types';
import { isPaper, PAPER_SETTING } from '../features/pages/settings';

const paper: SettingDef<'letter' | 'a4'> = {
  key: PAPER_SETTING,
  label: 'Default paper size',
  default: 'letter',
  validate: isPaper,
  section: 'Pages',
};

export default paper;
