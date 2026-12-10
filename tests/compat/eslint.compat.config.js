// Compatibility scan of the production build output (US-095-AC5).
// - Parsing at ecmaVersion 2022 rejects syntax newer than the oldest engines can run.
// - eslint-plugin-compat rejects web APIs Safari 15.4 or Chromium 110 lack.
// - ECMAScript built-ins newer than those engines are listed below (eslint-plugin-compat does not see them).
import compat from 'eslint-plugin-compat';
import globals from 'globals';

export const TARGET_BROWSERS = ['safari >= 15.4', 'chrome >= 110'];

// Uses that are feature-detected in third-party code, so a missing API is handled at run time.
// Each entry names where it comes from. Adding one needs a reason in the pull request.
export const GUARDED_APIS = [
  'navigator.connection', // react-dom: `navigator.connection && navigator.connection.downlink`, falls back to 5
];

const newerStatics = [
  ['Object', 'groupBy'],
  ['Map', 'groupBy'],
  ['Promise', 'withResolvers'],
  ['Promise', 'try'],
  ['Array', 'fromAsync'],
  ['Atomics', 'waitAsync'],
  ['RegExp', 'escape'],
  ['Iterator', 'from'],
].map(([object, property]) => ({ object, property, message: `${object}.${property} is newer than Safari 15.4 / Chromium 110.` }));

// Instance methods newer than the oldest engines. Method names survive minification.
const newerMethods = [
  'toSorted', 'toReversed', 'toSpliced', 'isWellFormed', 'toWellFormed', 'transferToFixedLength',
  'symmetricDifference', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom',
];

export default [
  {
    files: ['dist/**/*.js'],
    plugins: { compat },
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    settings: { browsers: TARGET_BROWSERS, polyfills: GUARDED_APIS },
    linterOptions: { reportUnusedDisableDirectives: 'off', noInlineConfig: true },
    rules: {
      'compat/compat': 'error',
      'no-restricted-properties': ['error', ...newerStatics],
      'no-restricted-syntax': [
        'error',
        {
          selector: `CallExpression > MemberExpression.callee > Identifier.property[name=/^(${newerMethods.join('|')})$/]`,
          message: 'Instance method newer than Safari 15.4 / Chromium 110.',
        },
      ],
    },
  },
];
