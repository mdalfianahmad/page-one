import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Oldest engines the shipped webviews may be (PRD: Target engines, US-095-AC5). */
export const BUILD_TARGETS = ['safari15.4', 'chrome110'];

export default defineConfig({
  plugins: [react()],
  base: './',
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: {
    target: BUILD_TARGETS,
    outDir: 'dist',
    assetsInlineLimit: 0,
    sourcemap: false,
  },
});
