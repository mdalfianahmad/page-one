// The one place native commands are invoked. Rejections `{kind, message, path?}` become DriverError.
import { invoke } from '@tauri-apps/api/core';
import { DriverError, type DriverErrorKind } from '../types';

const KINDS: ReadonlySet<string> = new Set<DriverErrorKind>([
  'not_granted', 'not_found', 'permission', 'disk_full', 'busy', 'invalid_name',
  'network', 'malformed', 'signature', 'cancelled', 'not_implemented', 'io',
]);

export function toDriverError(e: unknown, fallback: DriverErrorKind = 'io'): DriverError {
  if (e instanceof DriverError) return e;
  if (typeof e === 'object' && e !== null && 'kind' in e) {
    const { kind, message, path } = e as { kind: unknown; message?: unknown; path?: unknown };
    if (typeof kind === 'string' && KINDS.has(kind)) {
      return new DriverError(kind as DriverErrorKind, String(message ?? ''), typeof path === 'string' ? path : undefined);
    }
  }
  return new DriverError(fallback, e instanceof Error ? e.message : String(e));
}

export async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await (args === undefined ? invoke<T>(cmd) : invoke<T>(cmd, args));
  } catch (e) {
    throw toDriverError(e);
  }
}

/** Turns an async subscription into the synchronous unsubscribe the driver interfaces return. */
export function syncUnlisten(pending: Promise<() => void>): () => void {
  let unlisten: (() => void) | null = null;
  let cancelled = false;
  void pending.then(
    (u) => (cancelled ? u() : (unlisten = u)),
    () => undefined,
  );
  return () => {
    cancelled = true;
    unlisten?.();
  };
}
