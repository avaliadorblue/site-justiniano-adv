// Eventos próprios: uma ação, um sinal, nenhum dado digitado e nenhuma confirmação de contato
import { test, expect, PAGINAS, DADOS, MARCA, abrirWhatsapp, abrirTriagem, eventos, areaDeTransferencia } from './apoio/base.mjs';

const CAMPOS = {
  triagem_aberta: [], formulario_inicio: [], formulario_erro: ['motivo'], resumo_copiado: [],
  whatsapp_tentativa: ['origem', 'posicao', 'repeticao'], clique_telefone: ['origem', 'posicao'], clique_instagram: ['posicao'], clique_google: ['posicao'],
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
  const fluxo = p.tipo === 'inicial' || p.tipo === 'tema';
  await areaDeTransferencia(page, 'funciona');
  await page.goto(p.rota + '?utm_source=joao'); // parâmetro sintético que não pode aparecer nos eventos
  const wa = page.locator(fluxo ? '#contato-direto a' : 'footer a[href*="wa.me"]').first(), posicao = fluxo ? 'contato_direto' : 'rodape';
  await abrirWhatsapp(page, wa, p);
  const resumo = async () => (await eventos(page)).map(e => [e.evento, e.posicao, e.origem, e.repeticao, e.motivo].filter(Boolean).join(' '));
  expect(await resumo()).toEqual([`whatsapp_tentativa ${posicao} direta primeira`]);
  await expect(page.locator('#aviso-wa-acoes')).toBeVisible();
  await abrirWhatsapp(page, page.locator('#aviso-wa a[href*="wa.me"]'), p);
  expect((await resumo()).slice(1)).toEqual(['whatsapp_tentativa aviso direta repetida']);
  await page.click('#aviso-wa-fechar');
  await page.locator('footer a[href^="tel:"]').click();
  for (const alvo of ['a[href*="instagram.com"]', 'a[href*="google"]']) {
    const [aba] = await Promise.all([page.context().waitForEvent('page'), page.locator('footer ' + alvo).first().click()]);
    await aba.close();
  }
  expect((await resumo()).slice(2)).toEqual(['clique_telefone rodape direta', 'clique_instagram rodape', 'clique_google rodape']);
  if (fluxo) {
    const abrir = page.locator('#organizar > summary');
    for (let i = 0; i < 3; i++) { await abrir.click(); await page.waitForTimeout(60); } // abrir de novo não conta
    await page.click('#f-copiar');
    await page.fill('#f-nome', DADOS.nome);
    await page.fill('#f-resumo', DADOS.relato);
    await page.check('#f-quer-telefone');
    await page.click('#f-copiar');
    await page.fill('#f-telefone', DADOS.telefone);
    await page.click('#f-copiar');
    await expect(page.locator('#f-aviso')).toContainText('Resumo copiado');
    await abrirWhatsapp(page, page.locator('form[data-lead] a[href*="wa.me"]'), p);
    expect((await resumo()).slice(5)).toEqual(['triagem_aberta', 'formulario_erro resumo_vazio', 'formulario_inicio', 'formulario_erro telefone_invalido', 'resumo_copiado', 'whatsapp_tentativa triagem apos_triagem repetida']);
  }
  conferirFormato(await eventos(page), p);
  expect(await page.evaluate(() => [typeof window.dataLayer, typeof window.gtag, typeof window.fbq, localStorage.length + sessionStorage.length, document.cookie])).toEqual(['undefined', 'undefined', 'undefined', 0, '']);
});

test('toque duplo e botão do meio contam uma tentativa', async ({ page }) => {
  await page.goto('/usucapiao');
  const link = page.locator('#contato-direto a').first();
  await link.dblclick();
  await expect.poll(async () => (await eventos(page)).length).toBe(1);
  await page.waitForTimeout(300);
  expect(await eventos(page)).toHaveLength(1);
  await page.reload();
  await link.click({ button: 'middle' });
  await expect.poll(async () => (await eventos(page)).length).toBe(1);
});

test('a triagem usada, mesmo sem abrir o WhatsApp, não gera tentativa', async ({ page }) => {
  await page.goto('/inventario');
  await abrirTriagem(page);
  await expect.poll(async () => (await eventos(page)).length, 'o navegador avisa a abertura de forma assíncrona').toBe(1);
  await page.fill('#f-nome', DADOS.nome);
  expect((await eventos(page)).map(e => e.evento)).toEqual(['triagem_aberta', 'formulario_inicio']);
});
