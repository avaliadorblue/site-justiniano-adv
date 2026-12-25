// Testes no navegador. Uso: npm test (ou os scripts test:* do package.json). Guia: docs/testes.md
import { defineConfig } from '@playwright/test';

// Portas próprias, para não testar por engano um "npm run preview" aberto em outra janela
const porta = +(process.env.PORTA_TESTES || 8788);
const prova = process.env.RAIZ_TESTADA; // só testes/provas.mjs define: cópia do site com um erro proposital
const servidor = (variante, p) => ({
  command: `node testes/apoio/servidor.mjs ${variante} ${p}`,
  url: `http://localhost:${p}/robots.txt`,
  reuseExistingServer: false,
  timeout: 60_000,
  gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
});
const em = p => ({ baseURL: `http://localhost:${p}` });

export default defineConfig({
  testDir: 'testes',
  testMatch: '*.spec.mjs',
  outputDir: prova ? `${prova}/resultados` : '.testes/resultados',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0, // um teste instável deve aparecer como falha
  reporter: prova ? 'json' : [['list'], ['json', { outputFile: '.testes/resultado.json' }]],
  use: {
    locale: 'pt-BR',
    trace: 'off',
    serviceWorkers: 'block',
    // Segunda barreira: mesmo que algo escape da interceptação, nenhum nome externo é resolvido
    launchOptions: { args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] },
  },
  projects: [
    { name: 'comportamento', testIgnore: ['acessibilidade.spec.mjs', 'midia.spec.mjs'], use: em(porta) },
    { name: 'acessibilidade', testMatch: 'acessibilidade.spec.mjs', use: em(porta) },
    { name: 'midia-ads', testMatch: 'midia.spec.mjs', use: { ...em(porta + 1), variante: 'ads' } },
    { name: 'midia-gtm', testMatch: 'midia.spec.mjs', use: { ...em(porta + 2), variante: 'gtm' } },
  ],
  webServer: prova ? [servidor('site', porta)] : [servidor('site', porta), servidor('ads', porta + 1), servidor('gtm', porta + 2)],
});
