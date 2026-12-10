// Version numbers are three numbers with no suffix (PRD: Distribution and updates).
export type Version = readonly [number, number, number];

export function parseVersion(text: string): Version | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(text.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True only when `offered` is a valid version strictly greater than `installed`. */
export function isNewer(offered: string, installed: string): boolean {
  const a = parseVersion(offered);
  const b = parseVersion(installed);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i += 1) {
    if (a[i]! !== b[i]!) return a[i]! > b[i]!;
  }
  return false;
}
