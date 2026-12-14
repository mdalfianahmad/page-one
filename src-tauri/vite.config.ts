// Vite config for the desktop build (`tauri dev` / `tauri build`). Same app as the web build, with
// one difference: src/main.tsx boots on the real Tauri drivers (`startTauri(boot)`) instead of the
// fakes. The web build and the browser tests keep using the root vite.config.ts unchanged.
import { fileURLToPath } from 'node:url';
import { mergeConfig, type Plugin, type UserConfig } from 'vite';
import base from '../vite.config';

const root = fileURLToPath(new URL('..', import.meta.url));
const IMPORT = "import { startTauri } from './platform/tauri/start';\n";

/** Rewrites the single `boot()` call in src/main.tsx. Fails the build if there is not exactly one. */
export function transformMain(code: string): string {
  const count = code.split('boot()').length - 1;
  if (count !== 1) {
    throw new Error(`src/main.tsx must call boot() exactly once for the desktop build (found ${count}). Update src-tauri/vite.config.ts.`);
  }
  // The import goes after main.tsx's own imports, never before them. Modules run in import order, and
  // start.ts pulls in every view (and its styles) through the registries: placed first, it put the view
  // styles ahead of app.css, so same-specificity rules flipped and the Script view got padded (US-091-AC5).
  const lines = code.replace('boot()', 'startTauri(boot)').split('\n');
  let last = -1;
  lines.forEach((line, i) => {
    if (/^import\s.*;\s*$/.test(line)) last = i;
  });
  // Only one-line imports are recognised; anything import-like after the last one would end up after the
  // desktop start and change the style order again, so the build stops instead.
  if (lines.slice(last + 1).some((line) => /^\s*(import\b|\}\s*from\s)/.test(line))) {
    throw new Error('src/main.tsx imports must each be on one line ending in ";" for the desktop build. Update src-tauri/vite.config.ts.');
  }
  if (last < 0) throw new Error('src/main.tsx has no imports to place the desktop start after. Update src-tauri/vite.config.ts.');
  lines.splice(last + 1, 0, IMPORT.trimEnd());
  return lines.join('\n');
}

export function tauriEntry(): Plugin {
  return {
    name: 'page-one-tauri-entry',
    enforce: 'pre',
    transform(code: string, id: string) {
      return id.replace(/\\/g, '/').endsWith('/src/main.tsx') ? transformMain(code) : null;
    },
  };
}

const config: UserConfig = mergeConfig(base as UserConfig, {
  root,
  plugins: [tauriEntry()],
  // Tauri expects a fixed port and must see its own errors.
  server: { port: 1420, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
});

export default config;
