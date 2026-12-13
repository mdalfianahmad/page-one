// US-102-AC9: in the app build job on the macOS and Windows runners, the built executable started with
// --mcp (no app running) answers initialize and tools/list, returns app_unavailable for a tools/call,
// through real pipes, and exits 0 at end of input. These tests assert the workflow and the smoke script;
// the run itself is evidence only from a CI run URL.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

const root = resolve(__dirname, '../..');
const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
const smoke = join(root, 'scripts/mcp-smoke.mjs');

/** The text of one job: from `  <id>:` to the next job at the same indent. */
function job(id: string): string {
  const lines = ci.split('\n');
  const start = lines.findIndex((l) => l === `  ${id}:`);
  if (start < 0) throw new Error(`no job ${id}`);
  const end = lines.findIndex((l, i) => i > start && /^ {2}\S/.test(l));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

/** The steps of a job, each as its text. */
function steps(text: string): string[] {
  return text.split(/\n(?= {6}- )/).slice(1);
}

test('US-102-AC9: the app job runs the --mcp smoke script on the built executable on macOS and on Windows, after the build', () => {
  const app = steps(job('app'));
  const build = app.findIndex((s) => /- name: Build\n/.test(s));
  expect(build).toBeGreaterThan(-1);
  const smokeSteps = app.map((s, i) => [s, i] as const).filter(([s]) => s.includes('node scripts/mcp-smoke.mjs'));
  const mac = smokeSteps.find(([s]) => s.includes("if: runner.os == 'macOS'"));
  const win = smokeSteps.find(([s]) => s.includes("if: runner.os == 'Windows'"));
  expect(mac, 'a macOS smoke step').toBeDefined();
  expect(win, 'a Windows smoke step').toBeDefined();
  for (const [, i] of [mac!, win!]) expect(i).toBeGreaterThan(build);
  // The macOS step finds the executable inside the built bundle; the Windows step uses the built .exe.
  expect(mac![0]).toMatch(/bundle\/macos\/\*\.app/);
  expect(mac![0]).toMatch(/node scripts\/mcp-smoke\.mjs "\$bin"/);
  expect(win![0]).toMatch(/node scripts\/mcp-smoke\.mjs "src-tauri\\target\\\$\{\{ matrix\.target \}\}\\release\\page-one\.exe"/);
  // The job's matrix is still exactly macOS (Apple silicon) and Windows x64.
  expect(job('app')).toMatch(/os: macos-\S+\n\s+target: aarch64-apple-darwin/);
  expect(job('app')).toMatch(/os: windows-\S+\n\s+target: x86_64-pc-windows-msvc/);
});

test('US-102-AC9: the native job tests the mcpbridge crate on Linux, macOS, and Windows', () => {
  const native = job('native');
  expect(native).toMatch(/cargo test --manifest-path src-tauri\/Cargo\.toml -p fileio -p launch -p mcpbridge\n/);
  for (const os of ['ubuntu-', 'macos-', 'windows-']) expect(native).toContain(`- ${os}`);
});

/** A fake `--mcp` executable (a Node script) whose answers can be wrong in one place. */
function fake(flaw: 'none' | 'version' | 'tools' | 'call' | 'exit' | 'noise'): string {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-smoke-'));
  const file = join(dir, 'fake.mjs');
  const tools = ['get_script_summary', 'read_scene', 'read_script', 'list_suggestions', 'suggest_scene_body', 'suggest_new_scene', 'suggest_scene_summary', 'suggest_beat', 'suggest_scene_heading', 'suggest_title_page', 'save_script', 'new_script'];
  writeFileSync(
    file,
    `
import { createInterface } from 'node:readline';
const flaw = ${JSON.stringify(flaw)};
if (!process.argv.includes('--mcp')) process.exit(9);
const tools = ${JSON.stringify(tools)}.slice(0, flaw === 'tools' ? 11 : 12).map((name) => ({ name, description: 'd', inputSchema: { type: 'object' }, outputSchema: { type: 'object' } }));
const out = (m) => process.stdout.write(JSON.stringify(m) + '\\n');
if (flaw === 'noise') process.stdout.write('starting\\n');
createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (!('id' in m)) return;
  if (m.method === 'initialize') out({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: flaw === 'version' ? '1999-01-01' : m.params.protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'page-one', version: '1.0.0' }, instructions: 'Suggestions do not change the script: the writer reviews each one and accepts or rejects it.' } });
  else if (m.method === 'tools/list') out({ jsonrpc: '2.0', id: m.id, result: { tools } });
  else if (m.method === 'tools/call') out({ jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: (flaw === 'call' ? 'internal: ' : 'app_unavailable: ') + 'Page One is not running, or "Allow AI assistants" is off. Open Page One and turn it on in the AI assistant panel.' }] } });
}).on('close', () => process.exit(flaw === 'exit' ? 1 : 0));
`,
  );
  return file;
}

function runSmoke(fakeFile: string) {
  return spawnSync(process.execPath, [smoke, process.execPath, fakeFile], { encoding: 'utf8', timeout: 30_000 });
}

test('US-102-AC9: the smoke script passes an executable that answers as the criterion says, through real pipes', () => {
  const r = runSmoke(fake('none'));
  expect(r.stderr + r.stdout).toMatch(/mcp smoke: ok/);
  expect(r.status).toBe(0);
}, 30_000);

test('US-102-AC9: the smoke script fails on a wrong version, a missing tool, a wrong call result, a non-zero exit, or noise on stdout', () => {
  for (const flaw of ['version', 'tools', 'call', 'exit', 'noise'] as const) {
    const r = runSmoke(fake(flaw));
    expect(r.status, flaw).not.toBe(0);
    expect(r.stderr, flaw).toMatch(/mcp smoke: FAIL/);
  }
}, 60_000);
