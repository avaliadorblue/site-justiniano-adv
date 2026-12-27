// Localização, contato e avaliações na página inicial. O mapa é interceptado: nada é pedido ao Google
import { test, expect, CFG, PAGINAS, URL_WHATSAPP, direto } from './apoio/base.mjs';

const area = page => page.locator('[data-mapa]'), botao = page => page.getByRole('button', { name: 'Exibir mapa do Google' });

for (const [w, h] of [[320, 568], [390, 800], [768, 1024], [1440, 900]]) test(`mapa só depois do clique, em ${w} px`, async ({ page, vigia }) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/');
  await area(page).scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(200);
  await expect(page.locator('iframe'), 'nenhum quadro antes do clique').toHaveCount(0);
  expect(vigia.externas, 'rolar até o mapa não pede nada').toEqual([]);
  await expect(area(page)).toContainText('Ao exibir o mapa, seu navegador se conecta ao Google, que recebe dados técnicos do acesso e pode usar cookies.');
  const antes = await area(page).evaluate(e => e.offsetHeight);
  await botao(page).evaluate(b => { b.click(); b.click(); }); // cliques repetidos não duplicam
  const mapa = page.locator('[data-mapa] > iframe');
  await expect(page.locator('iframe')).toHaveCount(1);
  await expect(mapa).toBeVisible();
  for (const [a, v] of Object.entries({ src: CFG.mapaIncorporado, loading: 'lazy', width: '600', height: '450', referrerpolicy: 'strict-origin-when-cross-origin', title: /Mapa do Google.*Itu\/SP/, allowfullscreen: '' })) await expect(mapa).toHaveAttribute(a, v);
  await expect.poll(() => vigia.externas.map(e => e.url)).toEqual([CFG.mapaIncorporado]);
  const m = await mapa.evaluate(e => ({ largura: e.offsetWidth - e.parentElement.offsetWidth, altura: e.offsetHeight, area: e.parentElement.offsetHeight, fora: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  expect(m).toEqual({ largura: 0, altura: antes, area: antes, fora: 0 });
  await expect(area(page), 'o foco não se perde com a saída do botão').toBeFocused();
  expect(await page.evaluate(() => [window.__eventos.length, localStorage.length + sessionStorage.length, document.cookie]), 'o mapa não gera evento nem autorização').toEqual([0, 0, '']);
  for (const t of [CFG.endereco.logradouro, CFG.endereco.bairro, CFG.endereco.cep, CFG.horario.texto]) await expect(page.locator('#contato')).toContainText(t);
});

test('mapa pelo teclado', async ({ page }) => {
  await page.goto('/');
  await botao(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.tagName)).toBe('IFRAME');
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('endereço e rotas continuam; o botão do mapa não aparece', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-mapa] button')).toBeHidden();
    await expect(page.locator('iframe')).toHaveCount(0);
    for (const nome of [/rota no Google Maps/, /rota no Waze/]) await expect(page.locator('#contato').getByRole('link', { name: nome })).toBeVisible();
    await expect(page.locator('#contato dl')).toContainText(CFG.endereco.logradouro);
  });
});

for (const p of PAGINAS.filter(p => p.nome !== 'index')) test(`${p.nome}: sem mapa nem quadro`, async ({ page }) => {
  await page.goto(p.rota);
  await expect(page.locator('iframe, [data-mapa]')).toHaveCount(0);
});

test('destinos dos botões', async ({ page }) => {
  await page.goto('/');
  await expect(direto(page)).toHaveAttribute('href', URL_WHATSAPP);
  const link = nome => page.locator('#contato').getByRole('link', { name: nome });
  const rota = new URL(await link(/Google Maps/).getAttribute('href'));
  expect([rota.origin + rota.pathname, rota.searchParams.get('destination_place_id')]).toEqual(['https://www.google.com/maps/dir/', CFG.googlePlaceId]);
  expect(await link(/Waze/).getAttribute('href')).toBe(`https://waze.com/ul?ll=${CFG.latitude},${CFG.longitude}&navigate=yes`);
  const avaliar = link(/Avaliar no Google/);
  expect(await avaliar.getAttribute('href')).toBe(`https://search.google.com/local/writereview?placeid=${CFG.googlePlaceId}`);
  for (const l of [link(/Google Maps/), link(/Waze/), avaliar]) { await expect(l).toHaveAttribute('target', '_blank'); await expect(l).toHaveAttribute('rel', 'noopener noreferrer'); }
});

test('dados estruturados do escritório', async ({ page }) => {
  await page.goto('/');
  const d = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(t => JSON.parse(t)).find(x => x['@type'] === 'LegalService');
  expect(d).toMatchObject({ name: 'Justiniano Advocacia e Consultoria', telephone: '+551148133970', geo: { latitude: CFG.latitude, longitude: CFG.longitude }, address: { streetAddress: 'Av. Prudente de Moraes, 1092 - Jardim do Estádio', addressLocality: 'Itu', addressRegion: 'SP', postalCode: '13309-300' }, openingHoursSpecification: { opens: '09:00', closes: '18:00' } });
  expect(d.openingHoursSpecification.dayOfWeek).toHaveLength(5);
  expect(d.areaServed.map(a => a.name)).toEqual(expect.arrayContaining(['Itu', 'Salto', 'Indaiatuba']));
});
