// Paper and zoom values shared by the settings, the commands, and the Script view.
import type { Paper } from '../../core/model';

export const PAPER_SETTING = 'paper.default';
export const ZOOM_SETTING = 'view.zoom';

export const PAPERS: readonly Paper[] = ['letter', 'a4'];
export const PAPER_LABELS: Record<Paper, string> = { letter: 'US Letter', a4: 'A4' };
export const isPaper = (v: unknown): v is Paper => v === 'letter' || v === 'a4';

/** Zoom levels in percent. Zoom is a visual scale only: it never reaches the layout. */
export const ZOOM_LEVELS: readonly number[] = [100, 125, 150, 200];
export const isZoom = (v: unknown): v is number => typeof v === 'number' && ZOOM_LEVELS.includes(v);

/** The next zoom level up (`step` 1) or down (`step` -1), staying within the levels. */
export function stepZoom(current: number, step: 1 | -1): number {
  const i = ZOOM_LEVELS.indexOf(current);
  const at = i < 0 ? 0 : Math.min(ZOOM_LEVELS.length - 1, Math.max(0, i + step));
  return ZOOM_LEVELS[at]!;
}
