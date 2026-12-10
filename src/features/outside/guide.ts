// The format guide for AI tools (US-077): the repository's `src/assets/PAGE-ONE-FORMAT.md`, written
// next to the open script on request.
import type { AppContext } from '../../app/types';
import { folderOf } from '../files/paths';
import GUIDE from '../../assets/PAGE-ONE-FORMAT.md?raw';

export const FORMAT_GUIDE_NAME = 'PAGE-ONE-FORMAT.md';
export const FORMAT_GUIDE: string = GUIDE;

/** Writes the guide in the folder of `scriptPath` and tells the writer where it is. */
export async function saveFormatGuide(ctx: AppContext, scriptPath: string): Promise<void> {
  try {
    const path = await ctx.platform.fs.writeSibling(scriptPath, FORMAT_GUIDE_NAME, FORMAT_GUIDE);
    ctx.notices.show({ key: 'outside-guide', text: `Saved the format guide for AI tools as ${path}` });
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await ctx.platform.log.event({ type: 'error', area: 'fs', error: `format guide in ${folderOf(scriptPath)}: ${error}` });
    ctx.notices.show({ key: 'outside-guide', tone: 'error', text: `Could not save ${FORMAT_GUIDE_NAME} in ${folderOf(scriptPath)}: ${error}` });
  }
}
