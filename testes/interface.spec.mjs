// Menu, FAQ, barra de contato e funcionamento sem JavaScript
import { test, expect, PAGINAS, FLUXOS, semTransbordo } from './apoio/base.mjs';
import { utilizavelSemScript } from './apoio/sem-script.mjs';

const CELULAR = { width: 390, height: 800 };

/** Mede a barra na tela: cada botão, texto e ícone precisa estar inteiro dentro da tela e do próprio botão. */
const medirBarra = page => page.evaluate(() => {
  const barra = document.querySelector('.barra');
  const vw = document.documentElement.clientWidth, erros = [];
  if (!barra || !barra.checkVisibility()) return ['barra ausente'];
  const caixas = [...barra.querySelectorAll('a')].map(a => {
    const c = a.getBoundingClientRect(), nome = a.textContent.trim();
    if (c.left < -0.5 || c.right > vw + 0.5) erros.push(`corte da barra: botão "${nome}" vai de ${c.left.toFixed(0)} a ${c.right.toFixed(0)} em tela de ${vw}`);
    if (c.bottom > innerHeight + 0.5) erros.push(`botão "${nome}" abaixo da tela`);
    if (c.height < 43.9) erros.push(`botão "${nome}" com ${c.height.toFixed(1)}px de altura`);
    const faixa = document.createRange(); faixa.selectNodeContents(a);
    for (const r of [...faixa.getClientRects(), ...[...a.querySelectorAll('svg')].map(s => s.getBoundingClientRect())])
      if (r.width > 1 && (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5)) { erros.push(`corte da barra: texto de "${nome}" sai do botão`); break; }
    return c;
  });
  if (caixas.length !== 2) erros.push(`${caixas.length} botões`);
  else { const [a, b] = caixas; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) erros.push('botões sobrepostos'); }
  return erros;
});

for (const p of PAGINAS) test.describe(p.nome, () => {
  for (const [largura, fonte] of [[320, 100], [320, 200], [360, 100], [390, 100]])
    test(`barra e largura em ${largura} px, fonte ${fonte}%`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 640 });
      if (fonte !== 100) await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
      await page.goto(p.rota);
      await page.evaluate(() => document.fonts.ready);
      expect.soft(await semTransbordo(page), 'rolagem horizontal').toBeLessThanOrEqual(0);
      if (p.tipo === 'institucional') { await expect(page.locator('.barra')).toHaveCount(0); return; }
      expect(await medirBarra(page)).toEqual([]);
      // No fim da página, a barra não cobre o rodapé
      await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
      expect(await page.evaluate(() => document.querySelector('footer').getBoundingClientRect().bottom - document.querySelector('.barra').getBoundingClientRect().top), 'rodapé coberto').toBeLessThanOrEqual(1);
      expect(await medirBarra(page)).toEqual([]);
    });

  test('menu no celular: toque e teclado', async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await page.goto(p.rota);
    const botao = page.locator('#menu-botao'), menu = page.locator('#menu-movel');
    await expect(page.locator('#menu-reserva')).toBeHidden();
    await botao.click();
    await expect(menu).toBeVisible();
    await expect(botao).toHaveAttribute('aria-expanded', 'true');
    await expect(botao).toHaveAttribute('aria-label', 'Fechar menu');
    await botao.click();
    await expect(menu).toBeHidden();
    await botao.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Tab');
    expect(await menu.evaluate(m => m.contains(document.activeElement)), 'Tab entra no menu').toBe(true);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(botao).toBeFocused();
    await botao.click();
    await menu.locator('a').first().click();
    if (p.tipo !== 'erro' && await menu.locator('a').first().getAttribute('href').then(h => h.startsWith('#'))) await expect(menu).toBeHidden();
  });
});

for (const p of FLUXOS) test(`${p.nome}: FAQ por toque e teclado`, async ({ page }) => {
  await page.goto(p.rota);
  const perguntas = page.locator('button.faq-pergunta'), n = await perguntas.count();
  expect(n).toBeGreaterThanOrEqual(5);
  await expect(page.locator('span.faq-pergunta')).toHaveCount(0);
  const resposta = async i => page.locator('#' + await perguntas.nth(i).getAttribute('aria-controls'));
  const abertas = () => perguntas.evaluateAll(l => l.flatMap((b, i) => b.getAttribute('aria-expanded') === 'true' ? [i] : []));
  expect(await abertas()).toEqual([0]);
  await expect(await resposta(0)).toBeVisible();
  await perguntas.nth(1).click();
  expect(await abertas(), 'uma resposta por vez').toEqual([1]);
  await expect(await resposta(1)).toBeVisible();
  await expect(await resposta(0)).toBeHidden();
  await perguntas.nth(n - 1).focus();
  await page.keyboard.press('Enter');
  expect(await abertas()).toEqual([n - 1]);
  await page.keyboard.press('Space');
  expect(await abertas()).toEqual([]);
  await expect(await resposta(n - 1)).toBeHidden();
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: CELULAR });
  for (const p of PAGINAS) test(p.nome, async ({ page }) => {
    await page.goto(p.rota);
    await utilizavelSemScript(page, p);
  });
});

for (const p of PAGINAS.filter(x => x.tipo === 'tema')) test(`${p.nome}: trilha visível abaixo do cabeçalho e igual ao JSON-LD`, async ({ page }) => {
  for (const viewport of [{ width: 320, height: 640 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto(p.rota);
    const trilha = page.getByRole('navigation', { name: 'Caminho' }), [t, topo] = [await trilha.boundingBox(), await page.locator('#topo').boundingBox()];
    expect(t.y, 'trilha encoberta pelo cabeçalho').toBeGreaterThan(topo.y + topo.height);
    expect(t.x + t.width).toBeLessThanOrEqual(viewport.width);
  }
  const itens = await page.locator('script[type="application/ld+json"]').evaluateAll(l => l.map(e => JSON.parse(e.textContent)).flatMap(d => d['@graph'] ?? []).find(n => n['@type'] === 'BreadcrumbList').itemListElement.map(i => i.name));
  await expect(page.getByRole('navigation', { name: 'Caminho' })).toHaveText(itens.join(' / '));
  await page.getByRole('navigation', { name: 'Caminho' }).getByRole('link').click();
  await expect(page).toHaveURL(u => u.pathname === '/');
});
