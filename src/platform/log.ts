// The diagnostic log (US-093). One timestamped line per event in `app.log` in the log folder.
// It accepts paths, counts, versions, and error text only: LogEvent has no field for script content.
import { LOG_FILE_NAME, LOG_FILES_KEPT, LOG_ROTATE_BYTES } from '../core/constants';
import type { ClockDriver, FsDriver, LogDriver, LogEvent } from './types';

const quote = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n|\r/g, '\\n')}"`;
const bare = (s: string) => s.replace(/[\s"]/g, '_');

export function formatLogLine(time: number, e: LogEvent): string {
  const parts: string[] = [new Date(time).toISOString(), e.type];
  switch (e.type) {
    case 'save_failed':
    case 'settings_reset':
      parts.push(`path=${quote(e.path)}`, `error=${quote(e.error)}`);
      break;
    case 'outside_change_applied':
      parts.push(`path=${quote(e.path)}`);
      break;
    case 'merge_conflict':
    case 'script_opened':
      parts.push(`path=${quote(e.path)}`, `count=${Math.trunc(e.count)}`);
      break;
    case 'update_check':
      parts.push(`result=${e.result}`);
      if (e.version !== null) parts.push(`version=${bare(e.version)}`);
      if (e.error !== null) parts.push(`error=${quote(e.error)}`);
      break;
    case 'update_install':
      parts.push(`result=${e.result}`, `version=${bare(e.version)}`);
      if (e.error !== null) parts.push(`error=${quote(e.error)}`);
      break;
    case 'error':
      parts.push(`area=${e.area}`, `error=${quote(e.error)}`);
      break;
    // AI assistants: closed values and native error text only, never script or suggestion text.
    case 'assistant_access':
      parts.push(`result=${e.result}`);
      if (e.error !== null) parts.push(`error=${quote(e.error)}`);
      break;
    case 'assistant_call':
      parts.push(`tool=${bare(e.tool)}`, `result=${e.result}`);
      break;
    case 'suggestion':
      parts.push(`action=${e.action}`, `kind=${e.kind}`);
      break;
  }
  return parts.join(' ') + '\n';
}

const rotated = (n: number) => (n === 0 ? LOG_FILE_NAME : `${LOG_FILE_NAME}.${n}`);

export function createLog(deps: { fs: FsDriver; clock: ClockDriver }): LogDriver {
  const { fs, clock } = deps;
  const enc = new TextEncoder();
  let queue: Promise<void> = Promise.resolve();

  async function write(e: LogEvent): Promise<void> {
    const line = formatLogLine(clock.wallNow(), e);
    const size = await fs.appData.size('log', LOG_FILE_NAME);
    if (size > 0 && size + enc.encode(line).length > LOG_ROTATE_BYTES) {
      // app.log -> app.log.1 -> app.log.2; the oldest beyond LOG_FILES_KEPT is removed.
      await fs.appData.remove('log', rotated(LOG_FILES_KEPT - 1));
      for (let n = LOG_FILES_KEPT - 2; n >= 0; n--) await fs.appData.rename('log', rotated(n), rotated(n + 1));
    }
    await fs.appData.append('log', LOG_FILE_NAME, line);
  }

  return {
    event(e) {
      // Serialised so rotation and appends never interleave. Logging never throws.
      queue = queue.then(() => write(e)).catch(() => undefined);
      return queue;
    },
  };
}
