// Eventos próprios: uma ação, um sinal, nenhum dado digitado e nenhuma confirmação de contato
import { test, expect, PAGINAS, DADOS, MARCA, abrirWhatsapp, abrirRascunho, direto, eventos, areaDeTransferencia } from './apoio/base.mjs';

const CAMPOS = {
  whatsapp_tentativa: ['posicao', 'repeticao'], clique_telefone: ['posicao'], clique_instagram: ['posicao'], clique_google: ['posicao'],
};
const conferirFormato = (lista, p) => {
  for (const { tipo, evento, pagina, tipo_pagina, ...resto } of lista) {
    expect(tipo).toBe('site:medicao');
    expect([pagina, tipo_pagina]).toEqual([p.tipo === 'erro' ? 'erro_404' : p.nome, p.tipo]);
    expect(Object.keys(resto).sort(), evento).toEqual(CAMPOS[evento]);
    for (const v of Object.values(resto)) expect(v).toMatch(/^[a-z_]+$/);
  }
  const tudo = JSON.stringify(lista);
  expect(tudo, 'conteúdo digitado ou endereço em evento').not.toMatch(new RegExp(`${MARCA}|Sintética|99999|https?:|wa\\.me|Olá|joao`, 'i'));
  expect(tudo, 'o navegador não pode confirmar contato').not.toMatch(/confirm|recebid|enviad|convers|lead|contact|schedule/i);
};

for (const p of PAGINAS) test(`eventos de ${p.nome}`, async ({ page }) => {
  await areaDeTransferencia(page, 'funciona');
  await page.goto(p.rota + '?utm_source=joao'); // parâmetro sintético que não pode aparecer nos eventos
  const resumo = async () => (await eventos(page)).map(e => [e.evento, e.posicao, e.repeticao].filter(Boolean).join(' '));
  if (p.tipo !== 'institucional') {
    await page.locator('footer a[href="#contato-direto"]').click(); // ir ao aviso ainda não é intenção de abrir o WhatsApp
    expect(await resumo()).toEqual([]);
    await abrirWhatsapp(page, direto(page));
    expect(await resumo()).toEqual(['whatsapp_tentativa contato_direto primeira']);
    await expect(page.locator('#aviso-wa-acoes')).toBeVisible();
    await abrirWhatsapp(page, page.locator('#aviso-wa a[href*="wa.me"]'));
    expect((await resumo()).slice(1)).toEqual(['whatsapp_tentativa aviso repetida']);
    await page.click('#aviso-wa-fechar');
  }
  const antes = (await resumo()).length;
  await page.locator('footer a[href^="tel:"]').click();
  for (const alvo of ['a[href*="instagram.com"]', 'a[href*="google"]']) {
    const [aba] = await Promise.all([page.context().waitForEvent('page'), page.locator('footer ' + alvo).first().click()]);
    await aba.close();
  }
  expect((await resumo()).slice(antes)).toEqual(['clique_telefone rodape', 'clique_instagram rodape', 'clique_google rodape']);
  if (p.tipo === 'inicial' || p.tipo === 'tema') { // o rascunho não gera evento, nem ao copiar
    await abrirRascunho(page);
    await page.fill('#rascunho', DADOS.relato);
    await page.click('#copiar');
    await expect(page.locator('#estado')).toContainText('Texto copiado');
    expect(await resumo()).toHaveLength(antes + 3);
  }
  conferirFormato(await eventos(page), p);
  expect(await page.evaluate(() => [typeof window.dataLayer, typeof window.gtag, typeof window.fbq, localStorage.length + sessionStorage.length, document.cookie])).toEqual(['undefined', 'undefined', 'undefined', 0, '']);
});

test('toque duplo e botão do meio contam uma tentativa', async ({ page }) => {
  await page.goto('/usucapiao');
  const link = direto(page);
  await link.dblclick();
  await expect.poll(async () => (await eventos(page)).length).toBe(1);
  await page.waitForTimeout(300);
  expect(await eventos(page)).toHaveLength(1);
  await page.reload();
  await link.click({ button: 'middle' });
  await expect.poll(async () => (await eventos(page)).length).toBe(1);
});
