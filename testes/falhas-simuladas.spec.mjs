// Falhas provocadas de propósito, separadas dos demais testes. Cada erro previsto está declarado e precisa ocorrer.
import { test, expect, PAGINAS, FLUXOS, DADOS, abrirWhatsapp, conferirMensagem, areaDeTransferencia, direto, eventos } from './apoio/base.mjs';
import { utilizavelSemScript } from './apoio/sem-script.mjs';

test.describe('só site.js bloqueado', () => {
  test.use({ viewport: { width: 390, height: 800 }, errosEsperados: { lista: [/ERR_FAILED \(.*\/assets\/site\./, /recurso: \/assets\/site\./] } });
  for (const p of PAGINAS) test(p.nome, async ({ page }) => {
    await page.route(/\/assets\/site\./, r => r.abort());
    await page.goto(p.rota);
    await utilizavelSemScript(page, p);
  });
});

for (const p of FLUXOS) for (const modo of ['nega', 'ausente']) test(`cópia ${modo === 'nega' ? 'negada' : 'indisponível'}: ${p.nome}`, async ({ page }) => {
  await areaDeTransferencia(page, modo);
  await page.goto(p.rota);
  await conferirMensagem(page);
  await page.fill('#rascunho', DADOS.relato);
  await page.click('#copiar');
  await expect(page.locator('#estado')).toHaveText('Não foi possível copiar automaticamente. Selecione o texto e use a opção Copiar do seu dispositivo.');
  // O texto fica selecionado para a cópia manual
  expect(await page.locator('#rascunho').evaluate(t => document.activeElement === t && t.value.length > 0 && t.selectionStart === 0 && t.selectionEnd === t.value.length)).toBe(true);
  await abrirWhatsapp(page, direto(page));
});

test.describe('WhatsApp não abre', () => {
  test.use({ provedor: async ({}, use) => { await use(async r => { await r.abort(); return true; }); } });
  test('registra a tentativa, orienta e não confirma contato', async ({ page }) => {
    await page.goto('/usucapiao');
    const [aba] = await Promise.all([page.context().waitForEvent('page'), direto(page).click()]);
    await aba.close();
    const lista = await eventos(page);
    expect(lista.map(e => e.canal)).toEqual(['whatsapp']);
    expect(JSON.stringify(lista)).not.toMatch(/confirm|receb|lead/i);
    await expect(page.locator('#aviso-wa-texto')).toHaveText('Se o WhatsApp não abriu, tente de novo ou ligue para o escritório.');
  });
});

test('medição quebrada não atinge o contato', async ({ page }) => {
  const p = PAGINAS.find(x => x.nome === 'inventario');
  await page.goto(p.rota);
  await page.evaluate(() => { window.CustomEvent = function () { throw new Error('simulado'); }; });
  await abrirWhatsapp(page, direto(page));
  await expect(page.locator('#aviso-wa-texto')).toHaveText('Se o WhatsApp não abriu, tente de novo ou ligue para o escritório.');
  await conferirMensagem(page);
});

test('armazenamento do navegador bloqueado', async ({ page }) => {
  const p = PAGINAS.find(x => x.nome === 'index');
  await page.addInitScript(() => { for (const n of ['localStorage', 'sessionStorage']) Object.defineProperty(window, n, { get() { throw new DOMException('simulado', 'SecurityError'); } }); });
  await page.goto(p.rota);
  await conferirMensagem(page);
  await abrirWhatsapp(page, direto(page));
});

// Um elemento opcional a menos no HTML não pode derrubar o resto do script
for (const sel of ['#aviso-wa', '#ano', '#menu-reserva', '#menu-icone', '#menu-botao', '#menu-movel', '#rascunho-ajuda', '#rascunho', '#copiar', '#restaurar', '#estado', '#mapa-aviso', '[data-mapa] button', '#faq-2', '#aviso-wa-fechar'])
  test(`elemento ausente: ${sel}`, async ({ page }) => {
    await page.route(/\/(inventario|privacidade)$/, async rota => {
      const r = await rota.fetch(), h = await r.text();
      const headers = r.headers(); delete headers['content-security-policy']; // a CSP barraria o script que simula a falta
      await rota.fulfill({ response: r, headers, body: h.replace('<script src="/assets/site', `<script>document.querySelectorAll(${JSON.stringify(sel)}).forEach(e=>e.remove())</script><script src="/assets/site`) });
    });
    for (const nome of ['inventario', 'privacidade']) {
      const p = PAGINAS.find(x => x.nome === nome);
      await page.goto(p.rota);
      expect(await page.locator(sel).count()).toBe(0);
      await expect(page.locator('html')).toHaveClass(/\bjs\b/);
      if (nome === 'inventario') await abrirWhatsapp(page, direto(page));
    }
  });
