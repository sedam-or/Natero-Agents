import js from '@eslint/js';
import globals from 'globals';

/** The main process and its tests are plain JavaScript; the screens are checked by TypeScript. */
export default [
  { ignores: ['dist/**', 'dist-release/**', 'node_modules/**', 'src/**', 'build/**'] },
  js.configs.recommended,
  {
    files: ['**/*.cjs', '**/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { sourceType: 'module', globals: globals.node },
  },
  // These run code inside the app window through page.evaluate().
  { files: ['tests/**'], languageOptions: { globals: globals.browser } },
  {
    rules: {
      // Terminal output is full of control characters that have to be matched.
      'no-control-regex': 'off',
      // An empty catch is how this code says "best effort".
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
    },
  },
];
