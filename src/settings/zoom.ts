// US-030-AC1: the Script view's zoom in percent (100, 125, 150, 200). A visual scale only.
import type { SettingDef } from '../app/types';
import { isZoom, ZOOM_SETTING } from '../features/pages/settings';

const zoom: SettingDef<number> = {
  key: ZOOM_SETTING,
  label: 'Zoom',
  default: 100,
  validate: isZoom,
  section: 'Pages',
};

export default zoom;
