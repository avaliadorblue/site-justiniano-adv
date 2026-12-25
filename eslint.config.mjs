import js from '@eslint/js';
import globals from 'globals';

const regras = {
  ...js.configs.recommended.rules,
  eqeqeq: 'error',
  'no-implicit-globals': 'error',
  'no-unused-vars': ['error', { caughtErrors: 'none' }],
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-script-url': 'error',
};

export default [
  { ignores: ['dist/', 'versao-anterior/', '.testes/', '.wrangler/'] },
  // Código que vai ao navegador: a mesma versão da linguagem do build (es2018), sem módulos
  { files: ['src/**/*.js'], languageOptions: { ecmaVersion: 2020, sourceType: 'script', globals: globals.browser }, rules: regras },
  // O script comum não envia nem guarda nada
  { files: ['src/site.js'], rules: { 'no-restricted-globals': ['error', 'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'localStorage', 'sessionStorage', 'indexedDB'] } },
  { files: ['**/*.mjs'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node }, rules: regras },
  // Os testes também têm trechos executados dentro da página
  { files: ['testes/**/*.mjs', 'scripts/testar-ads.mjs'], languageOptions: { globals: globals.browser }, rules: { 'no-empty-pattern': 'off' } }, // o Playwright exige "{}" quando nada é usado
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: globals.node }, rules: regras },
];
