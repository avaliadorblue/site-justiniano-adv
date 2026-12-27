// Intenção de contato: uma ativação de WhatsApp ou telefone, um sinal, nenhum dado digitado e nenhuma confirmação de contato
import { test, expect, PAGINAS, DADOS, MARCA, abrirWhatsapp, conferirMensagem, direto, eventos, areaDeTransferencia } from './apoio/base.mjs';

const conferirFormato = lista => {
  for (const { tipo, canal, posicao, ...resto } of lista) {
    expect(tipo).toBe('site:intencao_contato');
    expect(['whatsapp', 'telefone']).toContain(canal);
    expect(['cabecalho', 'abertura', 'contato_direto', 'aviso', 'botao_fixo', 'rodape', 'conteudo']).toContain(posicao);
    expect(resto, 'nada além de canal e posição').toEqual({});
  }
  expect(JSON.stringify(lista), 'conteúdo digitado, endereço ou assunto em evento').not.toMatch(new RegExp(`${MARCA}|Sintética|https?:|wa\\.me|joao|usucapi|inventari`, 'i'));
};

for (const p of PAGINAS) test(`eventos de ${p.nome}`, async ({ page }) => {
  await areaDeTransferencia(page, 'funciona');
  await page.goto(p.rota + '?utm_source=joao'); // parâmetro sintético que não pode aparecer nos eventos
  const resumo = async () => (await eventos(page)).map(e => `${e.canal} ${e.posicao}`);
  if (p.tipo !== 'institucional') {
    await page.locator('footer a[href="#contato-direto"]').click(); // ir ao aviso ainda não é intenção de abrir o WhatsApp
    expect(await resumo()).toEqual([]);
    await abrirWhatsapp(page, direto(page));
    expect(await resumo()).toEqual(['whatsapp contato_direto']);
    await expect(page.locator('#aviso-wa-acoes')).toBeVisible();
    await abrirWhatsapp(page, page.locator('#aviso-wa a[href*="wa.me"]'));
    expect((await resumo()).slice(1)).toEqual(['whatsapp aviso']);
    await page.click('#aviso-wa-fechar');
  }
  const antes = (await resumo()).length;
  await page.locator('footer a[href^="tel:"]').click();
  for (const alvo of ['a[href*="instagram.com"]', 'a[href*="google"]']) {
    const [aba] = await Promise.all([page.context().waitForEvent('page'), page.locator('footer ' + alvo).first().click()]);
    await aba.close();
  }
  expect((await resumo()).slice(antes)).toEqual(['telefone rodape']);
  if (p.tipo === 'inicial' || p.tipo === 'tema') { // a mensagem não gera evento, nem ao editar, copiar ou restaurar
    await conferirMensagem(page);
    await page.fill('#rascunho', DADOS.relato);
    await page.click('#copiar');
    await expect(page.locator('#estado')).toContainText('Mensagem copiada');
    await page.click('#restaurar');
    await expect(page.locator('#estado')).toHaveText('Mensagem original restaurada.');
    expect(await resumo()).toHaveLength(antes + 1);
  }
  conferirFormato(await eventos(page));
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

test('teclado conta uma vez; clique simulado por script não conta', async ({ page }) => {
  await page.goto('/usucapiao');
  await direto(page).focus();
  const [aba] = await Promise.all([page.context().waitForEvent('page'), page.keyboard.press('Enter')]);
  await aba.close();
  await page.locator('#contato-direto a[href^="tel:"]').press('Enter');
  expect((await eventos(page)).map(e => e.canal)).toEqual(['whatsapp', 'telefone']);
  await page.evaluate(() => document.querySelector('#contato-direto a[href^="tel:"]').click());
  expect(await eventos(page)).toHaveLength(2);
});
