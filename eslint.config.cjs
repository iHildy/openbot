// ESLint 9 flat config
const globals = require('globals');
const tsParser = require('@typescript-eslint/parser');
const tsPlugin = require('@typescript-eslint/eslint-plugin');
const eslintConfigPrettier = require('eslint-config-prettier');
const js = require('@eslint/js');
const eslintPluginPrettierRecommended = require('eslint-plugin-prettier/recommended');
const typescriptPaths = require('eslint-plugin-typescript-paths');

module.exports = [
  // Base config for all JS/TS files
  {
    files: ['**/*.js', '**/*.ts', '**/*.jsx', '**/*.tsx'],
    ...js.configs.recommended,
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parser: tsParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
      'typescript-paths': typescriptPaths,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
    },
  },
  // Ignores
  {
    ignores: ['**/node_modules/**', '**/dist/**'],
  },
  // Prettier
  eslintConfigPrettier,
  eslintPluginPrettierRecommended,
];
