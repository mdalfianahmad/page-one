// US-102-AC9: node scripts/mcp-smoke.mjs <executable> [arguments before --mcp]
// Starts the built executable with --mcp through real pipes (no app running), sends initialize,
// notifications/initialized, tools/list, and one tools/call, closes standard input, and exits non-zero
// unless the answers match US-102-AC2, AC3, AC4 and the executable exits 0.
import { spawn } from 'node:child_process';

const TOOLS = ['get_script_summary', 'read_scene', 'read_script', 'list_suggestions', 'suggest_scene_body', 'suggest_new_scene', 'suggest_scene_summary', 'suggest_beat', 'suggest_scene_heading', 'suggest_title_page', 'save_script', 'new_script'];
const PROTOCOL = '2025-11-25';
const WAIT_MS = 15_000;

const [exe, ...prefix] = process.argv.slice(2);
if (!exe) {
  console.error('mcp smoke: FAIL usage: node scripts/mcp-smoke.mjs <executable>');
  process.exit(2);
}

const failures = [];
const check = (ok, what) => {
  if (!ok) failures.push(what);
};

const child = spawn(exe, [...prefix, '--mcp'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
let stderrBytes = 0;
child.stderr.on('data', (d) => (stderrBytes += d.length));
const exited = new Promise((res) => child.on('exit', (code, signal) => res({ code, signal })));
child.on('error', (e) => {
  console.error(`mcp smoke: FAIL could not start ${exe}: ${e.message}`);
  process.exit(1);
});

// Every standard output line must be a JSON-RPC message; replies are matched by id.
const waiting = new Map();
let buffered = '';
child.stdout.setEncoding('utf8');
child.stdout.on('data', (chunk) => {
  buffered += chunk;
  let nl;
  while ((nl = buffered.indexOf('\n')) >= 0) {
    const line = buffered.slice(0, nl).replace(/\r$/, '');
    buffered = buffered.slice(nl + 1);
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      check(false, `standard output carried a line that is not JSON (${line.length} characters)`);
      continue;
    }
    check(msg.jsonrpc === '2.0', 'every message is JSON-RPC 2.0');
    const resolve = waiting.get(msg.id);
    if (resolve) {
      waiting.delete(msg.id);
      resolve(msg);
    } else {
      check(false, `unexpected message with id ${JSON.stringify(msg.id)}`);
    }
  }
});

function request(id, method, params) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no answer to ${method} within ${WAIT_MS} ms`)), WAIT_MS);
    waiting.set(id, (m) => {
      clearTimeout(timer);
      resolve(m);
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

try {
  const init = await request(1, 'initialize', { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'mcp-smoke', version: '1' } });
  const r = init.result ?? {};
  check(r.protocolVersion === PROTOCOL, `initialize: protocolVersion ${JSON.stringify(r.protocolVersion)}`);
  check(JSON.stringify(r.capabilities) === JSON.stringify({ tools: { listChanged: false } }), 'initialize: capabilities');
  check(r.serverInfo?.name === 'page-one', 'initialize: serverInfo.name');
  check(typeof r.instructions === 'string' && /accept/.test(r.instructions) && /[Ss]uggest/.test(r.instructions), 'initialize: instructions say edits are suggestions to accept');

  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const list = await request(2, 'tools/list', {});
  const tools = list.result?.tools ?? [];
  check(JSON.stringify(tools.map((t) => t.name)) === JSON.stringify(TOOLS), `tools/list: ${tools.length} tools`);
  for (const t of tools) check(typeof t.description === 'string' && t.inputSchema?.type === 'object' && t.outputSchema?.type === 'object', `tools/list: ${t.name} schemas`);

  const started = Date.now();
  const call = await request(3, 'tools/call', { name: 'get_script_summary', arguments: {} });
  const took = Date.now() - started;
  const text = call.result?.content?.[0]?.text ?? '';
  check(call.result?.isError === true, 'tools/call: isError');
  check(text.startsWith('app_unavailable: ') && text.includes('Allow AI assistants') && text.includes('Open Page One'), 'tools/call: app_unavailable with the instructions');
  check(took < 2000, `tools/call answered in ${took} ms (limit 2000)`);
} catch (e) {
  check(false, e.message);
}

child.stdin.end();
let timer;
const timeout = new Promise((res) => (timer = setTimeout(() => res(null), WAIT_MS)));
const end = await Promise.race([exited, timeout]);
clearTimeout(timer);
if (!end) {
  check(false, 'did not exit after end of input');
  child.kill();
} else {
  check(end.code === 0, `exit code ${end.code}${end.signal ? ` (signal ${end.signal})` : ''}`);
}
check(buffered === '', 'standard output ended mid-line');

if (failures.length) {
  console.error(`mcp smoke: FAIL\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.error(`mcp smoke: ok (initialize, tools/list, app_unavailable, exit 0; ${stderrBytes} bytes of diagnostics)`);
process.exit(0);
