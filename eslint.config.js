const js = require('@eslint/js');
const globals = require('globals');

// Limites da política de Clean Code (CLAUDE.md). A pasta web/ entra aqui conforme for reorganizada.
module.exports = [
  { ignores: ['**/*', '!server/**', '!test/**', '!eslint.config.js'] },
  js.configs.recommended,
  {
    files: ['server/**/*.js', 'test/**/*.js', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: globals.node },
    rules: {
      'max-lines': ['error', 300],
      'max-lines-per-function': ['error', { max: 50, skipComments: true }],
      'max-depth': ['error', 2],
      'max-nested-callbacks': ['error', 3],
      'max-len': ['error', { code: 160 }],
      'max-classes-per-file': ['error', 1],
      complexity: ['error', 10],
      'no-else-return': ['error', { allowElseIf: false }],
      'no-console': 'error',
      'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_' }],
      eqeqeq: 'error',
      'prefer-const': 'error',
    },
  },
];
