// Localização, contato e avaliações na página inicial. O mapa é interceptado: nada é pedido ao Google
import { test, expect, CFG, URL_WHATSAPP, direto } from './apoio/base.mjs';

for (const [w, h] of [[320, 568], [390, 800], [768, 1024], [1440, 900]]) test(`mapa e cartão em ${w} px`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/');
  const mapa = page.locator('#contato iframe');
  await expect(page.locator('iframe')).toHaveCount(1);
  await expect(mapa).toHaveAttribute('src', CFG.mapaIncorporado);
  await expect(mapa).toHaveAttribute('loading', 'lazy');
  await mapa.scrollIntoViewIfNeeded();
  const m = await mapa.evaluate(e => { const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return { largura: r.width - p.width, altura: r.height, fora: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  expect(Math.abs(m.largura)).toBeLessThan(1);
  expect(m.altura).toBeGreaterThanOrEqual(300);
  expect(m.fora).toBeLessThanOrEqual(0);
  const cartao = page.locator('#contato');
  for (const t of [CFG.endereco.logradouro, CFG.endereco.bairro, CFG.endereco.cep, CFG.horario.texto]) await expect(cartao).toContainText(t);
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
