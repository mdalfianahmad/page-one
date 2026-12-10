// Recovery file naming (US-097-AC12): '<script name>.recovered-<n>.fountain', lowest free n from 1.

/** The script name without its final extension ('Late Shift.fountain' gives 'Late Shift'). */
function stem(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

export function recoveryFileName(scriptFileName: string, existing: string[]): string {
  // Compared without case: the macOS and Windows file systems treat these names as the same file.
  const taken = new Set(existing.map((n) => n.toLowerCase()));
  const name = stem(scriptFileName);
  for (let n = 1; ; n += 1) {
    const candidate = `${name}.recovered-${n}.fountain`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}
