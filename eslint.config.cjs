// ESLint 9 flat config
const globals = require("globals");
const tsParser = require("@typescript-eslint/parser");
const tsPlugin = require("@typescript-eslint/eslint-plugin");
const js = require("@eslint/js");

module.exports = [
  // Base config for all JS/TS files
  {
    files: ["**/*.js", "**/*.ts", "**/*.jsx", "**/*.tsx"],
    ...js.configs.recommended,
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parser: tsParser,
      ecmaVersion: "latest",
      sourceType: "module",
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      indent: ["error", "tab"],
      "linebreak-style": 0,
      quotes: ["error", "single"],
      semi: ["error", "always"],
    },
  },
  // Ignores
  {
    ignores: ["**/node_modules/**", "**/dist/**"],
  },
];
