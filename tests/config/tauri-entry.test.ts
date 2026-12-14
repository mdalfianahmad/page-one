// The desktop build boots the same src/main.tsx with the real Tauri drivers instead of the fakes,
// then runs the self-test when launched with --self-test (US-095-AC1).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { BUILD_TARGETS } from '../../vite.config';
import tauriViteConfig, { tauriEntry, transformMain } from '../../src-tauri/vite.config';

const root = resolve(__dirname, '../..');
const main = readFileSync(resolve(root, 'src/main.tsx'), 'utf8');
const tauriConf = JSON.parse(readFileSync(resolve(root, 'src-tauri/tauri.conf.json'), 'utf8'));

test('US-095-AC1: the desktop build starts src/main.tsx on the Tauri platform, which runs the self-test', () => {
  const out = transformMain(main);
  expect(out).toContain("import { startTauri } from './platform/tauri/start';");
  expect(out).toContain('startTauri(boot)');
  expect(out).not.toMatch(/\bboot\(\)/);
  // Everything else in main.tsx (fonts, styles, render) is kept as is.
  expect(out.replace("import { startTauri } from './platform/tauri/start';\n", '').replace('startTauri(boot)', 'boot()')).toBe(main);
  // The plugin applies it to src/main.tsx only.
  const plugin = tauriEntry();
  const transform = plugin.transform as (code: string, id: string) => string | null;
  expect(transform(main, resolve(root, 'src/main.tsx'))).toBe(out);
  expect(transform(main, resolve(root, 'src/app/boot.ts'))).toBeNull();
});

test('US-095-AC1: if main.tsx stops calling boot() exactly once, the desktop build fails instead of shipping fakes', () => {
  expect(() => transformMain(main.replace('boot()', 'start()'))).toThrow(/boot\(\)/);
  expect(() => transformMain(main + '\nboot();\n')).toThrow(/boot\(\)/);
});

test('US-095-AC1: the desktop build uses this config, keeps the engine targets, and runs the compat scan', () => {
  const cfg = tauriViteConfig;
  expect(cfg.build?.target).toEqual(BUILD_TARGETS);
  expect(cfg.build?.outDir).toBe('dist');
  expect(resolve(cfg.root ?? '')).toBe(root);
  expect(tauriConf.build.beforeBuildCommand).toBe('npx vite build --config src-tauri/vite.config.ts && npm run compat');
  expect(tauriConf.build.frontendDist).toBe('../dist');
});

async function builtCss(configFile: string | false): Promise<string> {
  const { build } = await import('vite');
  const out = await build({ configFile, root, logLevel: 'silent', build: { write: false } });
  const outputs = (Array.isArray(out) ? out : [out]) as { output: { fileName: string; type: string; source?: string | Uint8Array }[] }[];
  return outputs
    .flatMap((o) => o.output)
    .filter((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
    .map((f) => String(f.source))
    .join('\n');
}

test('US-091-AC5: the desktop build ships the same styles, in the same order, as the browser build the tests run on', async () => {
  const web = await builtCss(resolve(root, 'vite.config.ts'));
  const desktop = await builtCss(resolve(root, 'src-tauri/vite.config.ts'));
  expect(web.length).toBeGreaterThan(1000);
  // Same-specificity rules in different files (`.view` and `.view-script`) depend on order.
  expect(desktop.indexOf('.view{padding:24px}')).toBeLessThan(desktop.indexOf('.view-script{'));
  expect(desktop).toBe(web);
}, 60_000);

test('US-091-AC5: a multi-line import in main.tsx stops the desktop build instead of reordering styles', () => {
  const multi = main.replace("import { boot } from './app/boot';", "import {\n  boot,\n} from './app/boot';");
  expect(multi).not.toBe(main);
  expect(() => transformMain(multi)).toThrow(/one line/);
});

test('US-099-AC6: on macOS the window has no separate title strip; its buttons sit in the app top bar, which can drag the window', () => {
  const win = tauriConf.app.windows[0];
  expect(win.titleBarStyle).toBe('Overlay');
  expect(win.hiddenTitle).toBe(true);
  expect(win.trafficLightPosition).toEqual({ x: 18, y: 26 }); // tao grows the button strip to 14 + y and keeps the buttons 7px off its bottom: centre at y, the 52px bar's middle;
  expect(win.decorations ?? true).toBe(true); // Windows keeps its normal frame
  const caps = JSON.parse(readFileSync(resolve(root, 'src-tauri/capabilities/default.json'), 'utf8'));
  expect(caps.permissions).toContain('core:window:allow-start-dragging');
});
