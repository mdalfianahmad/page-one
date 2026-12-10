// US-008-AC1: "Update automatically", on by default.
import type { SettingDef } from '../app/types';

const automatic: SettingDef<boolean> = {
  key: 'update.automatic',
  label: 'Update automatically',
  default: true,
  validate: (v): v is boolean => typeof v === 'boolean',
  section: 'Updates',
};

export default automatic;
