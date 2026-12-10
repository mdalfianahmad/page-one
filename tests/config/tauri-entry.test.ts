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
