const js = require('@eslint/js');
const globals = require('globals');

// Limites da política de Clean Code (CLAUDE.md).
const PASTAS_REORGANIZADAS = ['server/**', 'test/**', 'web/painel/**', 'web/tv/**', 'web/totem/**', 'web/shared/*.js', 'web/certificado/*.js', 'web/sw.js', 'scripts/**', 'programa-de-impressao/**', 'eslint.config.js'];
const REGRAS_DA_POLITICA = {
  'max-lines': ['error', 300],
  'max-lines-per-function': ['error', { max: 50, skipComments: true }],
  'max-depth': ['error', 2],
  'max-nested-callbacks': ['error', 3],
  // HTML e SQL em templates ficam legíveis em linhas longas
  'max-len': ['error', { code: 160, ignoreTemplateLiterals: true, ignoreStrings: true }],
  'max-classes-per-file': ['error', 1],
  complexity: ['error', 10],
  'no-else-return': ['error', { allowElseIf: false }],
  'no-console': 'error',
  'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_' }],
  eqeqeq: 'error',
  'prefer-const': 'error',
};

module.exports = [
  { ignores: ['**/*', ...PASTAS_REORGANIZADAS.map((pasta) => `!${pasta}`), '!web/', '!web/shared/', '!web/certificado/'] },
  js.configs.recommended,
  {
    files: ['web/**/*.js'],
    // io: cliente do Socket.IO, carregado por <script> antes do painel
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser, io: 'readonly' } },
    rules: REGRAS_DA_POLITICA,
  },
  {
    // o service worker é um script clássico, com as variáveis globais próprias dele (self, caches, clients)
    files: ['web/sw.js'],
    languageOptions: { sourceType: 'script', globals: globals.serviceworker },
  },
  {
    // os trechos que o Playwright executa dentro da página usam document e window
    files: ['test/navegador/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.node },
    rules: REGRAS_DA_POLITICA,
  },
  {
    files: ['server/**/*.js', 'test/**/*.js', 'programa-de-impressao/**/*.js', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: globals.node },
    rules: REGRAS_DA_POLITICA,
  },
];
