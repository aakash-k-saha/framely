// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'api/dist/*'],
  },
  {
    // A zod schema and its inferred type share one name on purpose (e.g. ApiErrorBody).
    files: ['shared/**/*.ts', 'api/**/*.ts'],
    rules: { '@typescript-eslint/no-redeclare': 'off' },
  },
]);
