// Falhas provocadas de propósito, separadas dos demais testes. Cada erro previsto está declarado e precisa ocorrer.
import { test, expect, PAGINAS, FLUXOS, DADOS, abrirWhatsapp, abrirTriagem, areaDeTransferencia, eventos } from './apoio/base.mjs';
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
  await abrirTriagem(page);
  await page.fill('#f-resumo', DADOS.relato);
  await page.click('#f-copiar');
  await expect(page.locator('#f-aviso')).toContainText('não permitiu a cópia automática');
  await expect(page.locator('#f-aviso')).not.toContainText('Resumo copiado');
  // O texto fica selecionado para a cópia manual
  expect(await page.locator('#f-texto').evaluate(t => document.activeElement === t && t.value.length > 0 && t.selectionStart === 0 && t.selectionEnd === t.value.length)).toBe(true);
  expect((await eventos(page)).map(e => e.evento)).not.toContain('resumo_copiado');
  await abrirWhatsapp(page, page.locator('form[data-lead] a[href*="wa.me"]'), p);
});

test.describe('WhatsApp não abre', () => {
  test.use({ provedor: async ({}, use) => { await use(async r => { await r.abort(); return true; }); } });
  test('registra a tentativa, orienta e não confirma contato', async ({ page }) => {
    await page.goto('/usucapiao');
    const [aba] = await Promise.all([page.context().waitForEvent('page'), page.locator('#contato-direto a').first().click()]);
    await aba.close();
    const lista = await eventos(page);
    expect(lista.map(e => e.evento)).toEqual(['whatsapp_tentativa']);
    expect(JSON.stringify(lista)).not.toMatch(/confirm|receb|lead/i);
    await expect(page.locator('#aviso-wa-texto')).toContainText('Se ele não abriu, tente de novo ou ligue');
  });
});

test('medição quebrada não atinge o contato', async ({ page }) => {
  const p = PAGINAS.find(x => x.nome === 'inventario');
  await page.goto(p.rota);
  await page.evaluate(() => { window.CustomEvent = function () { throw new Error('simulado'); }; });
  await abrirWhatsapp(page, page.locator('#contato-direto a').first(), p);
  await expect(page.locator('#aviso-wa-texto')).toContainText('Falta enviar');
  await abrirTriagem(page);
});

test('armazenamento do navegador bloqueado', async ({ page }) => {
  const p = PAGINAS.find(x => x.nome === 'index');
  await page.addInitScript(() => { for (const n of ['localStorage', 'sessionStorage']) Object.defineProperty(window, n, { get() { throw new DOMException('simulado', 'SecurityError'); } }); });
  await page.goto(p.rota);
  await abrirTriagem(page);
  await abrirWhatsapp(page, page.locator('#contato-direto a').first(), p);
});

// Um elemento opcional a menos no HTML não pode derrubar o resto do script
for (const sel of ['#aviso-wa', '#ano', '#menu-link', '#menu-icone', '#menu-botao', '#menu-movel', '[data-sem-js]', '#faq-2', '#aviso-wa-fechar'])
  test(`elemento ausente: ${sel}`, async ({ page }) => {
    await page.route(/\/(inventario|privacidade)$/, async rota => {
      const r = await rota.fetch(), h = await r.text();
      await rota.fulfill({ response: r, body: h.replace('<script src="/assets/site', `<script>document.querySelectorAll(${JSON.stringify(sel)}).forEach(e=>e.remove())</script><script src="/assets/site`) });
    });
    for (const nome of ['inventario', 'privacidade']) {
      const p = PAGINAS.find(x => x.nome === nome);
      await page.goto(p.rota);
      expect(await page.locator(sel).count()).toBe(0);
      await expect(page.locator('html')).toHaveClass(/\bjs\b/);
      await abrirWhatsapp(page, page.locator('footer a[href*="wa.me"]').first(), p);
    }
  });
