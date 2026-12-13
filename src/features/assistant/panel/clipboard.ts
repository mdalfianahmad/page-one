// Copy (US-100-AC5): navigator.clipboard.writeText, else document.execCommand('copy') on the read-only
// field, which is selected first. Both were checked in each engine before use (tests/e2e/assistant/clipboard.spec.ts,
// self-test check `clipboard`). Resolves false when neither copied; the field stays selectable by hand.
export async function copyText(text: string, field: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    if (typeof navigator.clipboard?.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // refused (no permission, no user gesture): fall back below
  }
  if (!field || typeof document.execCommand !== 'function') return false;
  field.focus();
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}
