// The script's storylines: the names its scenes carry, in order of first appearance in the file.
// Nothing is stored: the list is read from the scenes each time, so a name written by another tool
// is listed as soon as the script is read.
import type { SceneInfo } from '../../core/model';

export function storylineNames(scenes: readonly SceneInfo[]): string[] {
  const names: string[] = [];
  for (const s of scenes) if (s.storyline !== null && !names.includes(s.storyline)) names.push(s.storyline);
  return names;
}

/** The label of a scene with no storyline. */
export const NO_STORYLINE = 'No storyline';
