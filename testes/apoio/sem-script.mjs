import { expect, CFG, TEL, abrirWhatsapp, direto } from './base.mjs';

/** Página em que site.js não rodou: links, navegação e FAQ precisam bastar. */
export async function utilizavelSemScript(page, p) {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // sem JavaScript, o Playwright não percebe o fim da rolagem suave
  await expect(page.locator('button:visible'), 'botão sem função').toHaveCount(0);
  for (const r of await page.locator('.faq-resposta').all()) await expect(r).toBeVisible();
  const rodape = page.locator('footer');
  await expect(rodape.locator('p:has(strong:text-is("Ligar")) a')).toHaveAttribute('href', TEL);
  if (p.tipo !== 'institucional') {
    await rodape.locator('a[href="#contato-direto"]').click();
    await expect(page.locator('#aviso-contato')).toBeInViewport();
    await abrirWhatsapp(page, direto(page));
  }
  // Mensagem pronta e selecionável; endereço, rotas e avaliação sem depender do mapa
  if (p.tipo === 'inicial' || p.tipo === 'tema') {
    const campo = page.locator('#rascunho');
    await expect(campo).toBeVisible();
    await campo.click();
    await campo.press('ControlOrMeta+a');
    await expect(campo).toHaveValue(CFG.mensagemWhatsApp);
    expect(await campo.evaluate(t => t.value.slice(t.selectionStart, t.selectionEnd))).toBe(CFG.mensagemWhatsApp);
  }
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(rodape).toContainText(CFG.endereco.logradouro);
  for (const nome of [/rota no Google Maps/, /rota no Waze/, /Avaliar o escritório no Google/]) await expect(rodape.getByRole('link', { name: nome })).toBeVisible();
  // Menu nativo: abre, navega e não fica sobre o texto depois do toque
  const menu = page.locator('#menu-reserva');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })).catch(() => {});
  await menu.locator('summary').scrollIntoViewIfNeeded();
  await menu.locator('summary').click();
  const links = menu.locator('nav a');
  expect(await links.count()).toBeGreaterThanOrEqual(4);
  await expect(links.first()).toBeVisible();
  const destino = await links.nth(1).getAttribute('href');
  await links.nth(1).click();
  await expect(page).toHaveURL(u => u.href.endsWith(destino));
  if (destino.startsWith('#')) {
    await expect(page.locator(destino)).toBeInViewport();
    await expect(page.locator('#topo'), 'cabeçalho aberto sobre o texto').not.toBeInViewport();
  }
}
