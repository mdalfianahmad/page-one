// Judges one self-test run in CI: node selftest-verify.mjs <pass|fail> <exit code> <result file>
// pass: exit 0, a result file, at least one check, every check passed.
// fail (--self-test-fail): non-zero exit, a result file, and the built-in force-fail check failed.
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** @returns {{ok: boolean, message: string}} */
export function verify(mode, exitCode, fileText) {
  if (fileText === null) return { ok: false, message: `no result file (exit ${exitCode})` };
  let results;
  try {
    results = JSON.parse(fileText).results;
  } catch (e) {
    return { ok: false, message: `result file is not JSON: ${e.message}` };
  }
  if (!Array.isArray(results) || results.length === 0) return { ok: false, message: 'result file lists no checks' };
  const failed = results.filter((r) => r.pass !== true).map((r) => `${r.name}: ${r.detail}`);
  if (mode === 'pass') {
    if (exitCode !== 0) return { ok: false, message: `exit ${exitCode}; failed: ${failed.join('; ') || 'none listed'}` };
    if (failed.length) return { ok: false, message: `exit 0 but failed: ${failed.join('; ')}` };
    return { ok: true, message: `${results.length} checks passed` };
  }
  const forced = results.find((r) => r.name === 'force-fail');
  if (exitCode === 0) return { ok: false, message: 'exit 0 with --self-test-fail: the self-test cannot fail' };
  if (!forced || forced.pass !== false) return { ok: false, message: `exit ${exitCode} but force-fail did not fail` };
  return { ok: true, message: `exit ${exitCode}; force-fail failed as intended` };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [mode, code, file] = process.argv.slice(2);
  const text = file && existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (text) console.log(text);
  const { ok, message } = verify(mode, Number(code), text);
  console.log(`self-test ${mode}: ${ok ? 'OK' : 'FAILED'}: ${message}`);
  process.exit(ok ? 0 : 1);
}
