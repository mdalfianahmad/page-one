import type { CheckDef } from '../../app/types';

/**
 * The AI assistant panel's Copy buttons (US-100-AC5) need one of: `navigator.clipboard.writeText`, or
 * `document.execCommand('copy')` on a selected read-only field. The self-test runs without a click, and
 * engines only write the clipboard from one, so this checks that the engine offers them; the browser
 * layer (tests/e2e/assistant/clipboard.spec.ts) copies for real from a click. It never touches the clipboard.
 */
const clipboardCheck: CheckDef = {
  name: 'clipboard',
  run() {
    const writeText = typeof navigator.clipboard?.writeText === 'function';
    const execCopy = typeof document.execCommand === 'function' && document.queryCommandSupported?.('copy') === true;
    if (!writeText && !execCopy) throw new Error('Neither navigator.clipboard.writeText nor execCommand("copy") is available');
    return `writeText ${writeText ? 'available' : 'missing'}, execCommand copy ${execCopy ? 'supported' : 'missing'}`;
  },
};

export default clipboardCheck;
