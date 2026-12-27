// Contato, aviso e mensagem sugerida nas páginas com atendimento
import { test, expect, CFG, PAGINAS, FLUXOS, DADOS, TEL, URL_WHATSAPP, abrirWhatsapp, conferirMensagem, areaDeTransferencia, direto, semTransbordo } from './apoio/base.mjs';

test('são 11 páginas com contato e mensagem sugerida', () => { expect(FLUXOS.map(p => p.nome)).toHaveLength(11); });

for (const p of FLUXOS) test.describe(p.nome, () => {
  for (const [aparelho, viewport] of [['celular', { width: 390, height: 800 }], ['computador', { width: 1280, height: 900 }]])
    test(`fluxo completo, ${aparelho}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await areaDeTransferencia(page, 'funciona');
      await page.goto(p.rota);
      await abrirWhatsapp(page, direto(page));
      await expect(page.locator('#aviso-wa-texto')).toHaveText('Se o WhatsApp não abriu, tente de novo ou ligue para o escritório.');
      await page.click('#aviso-wa-fechar');
      await expect(page.locator('#aviso-wa-texto')).toBeEmpty();
      await page.locator('#contato-direto a[href^="tel:"]').click();
      expect(await page.evaluate(() => window.__tel)).toEqual([TEL]);
      // A mensagem do site já está no campo. Copiar e restaurar só a pedido
      const campo = page.locator('#rascunho'), estado = page.locator('#estado'), copiado = () => page.evaluate(() => navigator.clipboard.readText());
      await conferirMensagem(page);
      expect(await copiado(), 'nada copiado sem pedido').toBe('');
      await page.click('#copiar');
      await expect(estado).toHaveText('Mensagem copiada. Abra o WhatsApp e cole o texto na conversa.');
      expect(await copiado()).toBe(CFG.mensagemWhatsApp);
      for (const vazio of ['', '  \n ']) {
        await campo.fill(vazio);
        await page.click('#copiar');
        await expect(estado).toHaveText('Digite uma mensagem ou restaure o texto original.');
        await expect(campo).toBeFocused();
        await expect(campo, 'texto apagado não volta sozinho').toHaveValue(vazio);
      }
      await campo.fill(DADOS.relato);
      await page.click('#copiar');
      await expect(estado).toHaveText('Mensagem copiada. Abra o WhatsApp e cole o texto na conversa.');
      expect(await copiado()).toBe(DADOS.relato);
      expect(page.context().pages(), 'copiar não abre conversa').toHaveLength(1);
      await abrirWhatsapp(page, direto(page));
      await expect(campo).toHaveValue(DADOS.relato);
      await campo.fill('a'.repeat(598));
      await campo.press('End');
      await campo.pressSequentially('bcdef');
      expect((await campo.inputValue()).length, 'limite de 600').toBe(600);
      await page.locator('#restaurar').press('Enter');
      await expect(estado).toHaveText('Mensagem original restaurada.');
      await expect(campo).toHaveValue(CFG.mensagemWhatsApp);
      await expect(campo).toBeFocused();
      expect(await copiado(), 'restaurar não copia').toBe(DADOS.relato);
      expect(await semTransbordo(page)).toBeLessThanOrEqual(0);
    });

  test('sair, voltar e recarregar volta à mensagem original e não grava a edição', async ({ page }) => {
    await page.goto(p.rota);
    for (const volta of ['voltar', 'recarregar']) {
      await page.fill('#rascunho', DADOS.relato);
      if (volta === 'voltar') { await page.locator('footer a[href="/privacidade"]').click(); await page.waitForURL('**/privacidade'); await page.goBack(); } else await page.reload();
      await expect(page.locator('#rascunho')).toBeAttached();
      await page.waitForTimeout(150); // o navegador devolve os campos depois de carregar
      expect(await page.inputValue('#rascunho'), 'edição restaurada pelo histórico').toBe(CFG.mensagemWhatsApp);
    }
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length), 'nada gravado').toBe(0);
  });
});

for (const p of PAGINAS) test(`${p.nome}: atalhos passam pelo aviso e os links são neutros`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(p.rota);
  const hrefs = await page.locator('a[href*="wa.me"], a[href*="whatsapp"]:not([href*="legal"])').evaluateAll(l => l.map(a => a.getAttribute('href')));
  expect([...new Set(hrefs)]).toEqual(p.tipo === 'institucional' ? [] : [URL_WHATSAPP]);
  expect(await page.locator('a[href*="wa.me"]').evaluateAll(l => l.filter(a => !a.closest('#contato-direto, #aviso-wa')).map(a => a.outerHTML.slice(0, 120))), 'atalho sem passar pelo aviso').toEqual([]);
  expect(await page.locator('form').count()).toBe(0);
  const atalhos = page.locator('a[href$="#contato-direto"]:visible'), n = await atalhos.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    await atalhos.nth(i).click();
    await expect(page.locator('#aviso-contato'), 'aviso visível antes da saída').toBeInViewport({ ratio: 1 });
    await expect(direto(page)).toBeInViewport({ ratio: 1 });
    expect(page.context().pages()).toHaveLength(1);
    if (p.tipo === 'institucional') await page.goto(p.rota); else await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  }
  if (p.tipo !== 'institucional') { await page.locator('.barra a[href^="tel:"]').click(); expect(await page.evaluate(() => window.__tel)).toEqual([TEL]); }
});

test('navegador que ignora a nova aba: a saída continua neutra', async ({ page }) => {
  await page.goto('/inventario');
  await direto(page).evaluate(a => a.removeAttribute('target'));
  const [r] = await Promise.all([page.waitForRequest(/wa\.me/), direto(page).click()]);
  expect(r.url()).toBe(URL_WHATSAPP);
  expect(r.headers().referer, 'o WhatsApp não recebe a página de origem').toBeUndefined();
});
