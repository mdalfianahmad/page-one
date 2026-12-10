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
  return IMPORT + code.replace('boot()', 'startTauri(boot)');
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
