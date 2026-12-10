import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import compat from 'eslint-plugin-compat';
import globals from 'globals';

// Architecture rules (CLAUDE.md):
// - only src/platform/tauri/** may import @tauri-apps/*
// - no real clock or timers outside the platform drivers
const tauriImportBan = {
  patterns: [
    {
      group: ['@tauri-apps/*', '@tauri-apps/**'],
      message: 'Only src/platform/tauri/** may import @tauri-apps/*. Use the drivers in src/platform.',
    },
  ],
};

const clockBan = [
  { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: 'Use the clock driver.' },
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Use the clock driver.' },
  { selector: "CallExpression[callee.object.name='performance'][callee.property.name='now']", message: 'Use the clock driver.' },
  { selector: "CallExpression[callee.name=/^(setTimeout|setInterval)$/]", message: 'Use the clock driver timers.' },
  { selector: "CallExpression[callee.object.name='window'][callee.property.name=/^(setTimeout|setInterval|alert|confirm|prompt)$/]", message: 'Use the clock driver; no modal dialogs.' },
  { selector: "CallExpression[callee.name=/^(alert|confirm|prompt)$/]", message: 'No modal dialogs. Use notices.' },
];

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'src-tauri/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-imports': ['error', tauriImportBan],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { compat },
    settings: { browsers: ['safari >= 15.4', 'chrome >= 110'] },
    rules: { 'compat/compat': 'error', 'no-restricted-syntax': ['error', ...clockBan] },
  },
  {
    files: ['tests/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...clockBan.slice(0, 3)] },
  },
  {
    // The platform drivers own the real clock and timers.
    files: ['src/platform/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['src/platform/tauri/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['**/*.{js,mjs,cjs}', '*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
