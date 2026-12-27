// Localização, mapa e convite para avaliar, no rodapé de todas as páginas. O mapa é interceptado: nada é pedido ao Google
import { test, expect, CFG, PAGINAS, URL_WHATSAPP, direto } from './apoio/base.mjs';

const area = page => page.locator('[data-mapa]'), botao = page => page.getByRole('button', { name: 'Exibir mapa do Google' });

const LARGURAS = [[320, 568], [360, 740], [390, 800], [768, 1024], [1024, 768], [1280, 800], [1440, 900]];
const fora = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
for (const p of PAGINAS) test(`${p.nome}: um mapa, só depois do clique, e um convite para avaliar`, async ({ page, vigia }) => {
  await page.goto(p.rota);
  for (const [width, height] of LARGURAS) {
    await page.setViewportSize({ width, height });
    await area(page).scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect(botao(page)).toBeVisible();
    expect(await fora(page), `rolagem horizontal em ${width} px`).toBeLessThanOrEqual(0);
  }
  await page.waitForTimeout(200);
  await expect(page.locator('iframe'), 'nenhum quadro antes do clique').toHaveCount(0);
  expect(vigia.externas, 'rolar até o mapa não pede nada').toEqual([]);
  await expect(area(page)).toHaveCount(1);
  await expect(area(page)).toContainText('Ao exibir o mapa, seu navegador se conecta ao Google, que recebe dados técnicos do acesso e pode usar cookies.');
  const alturas = {};
  for (const [width, height] of LARGURAS) { await page.setViewportSize({ width, height }); alturas[width] = await area(page).evaluate(e => e.offsetHeight); }
  await botao(page).evaluate(b => { b.click(); b.click(); }); // cliques repetidos não duplicam
  const mapa = page.locator('[data-mapa] > iframe');
  await expect(page.locator('iframe')).toHaveCount(1);
  for (const [a, v] of Object.entries({ src: CFG.mapaIncorporado, loading: 'lazy', width: '600', height: '450', referrerpolicy: 'strict-origin-when-cross-origin', title: /Mapa do Google.*Itu\/SP/, allowfullscreen: '' })) await expect(mapa).toHaveAttribute(a, v);
  await expect(area(page), 'o foco não se perde com a saída do botão').toBeFocused();
  for (const [width, height] of LARGURAS) {
    await page.setViewportSize({ width, height });
    const m = await mapa.evaluate(e => ({ largura: e.offsetWidth - e.parentElement.offsetWidth, altura: e.offsetHeight, area: e.parentElement.offsetHeight }));
    expect({ ...m, fora: await fora(page) }, `${width} px`).toEqual({ largura: 0, altura: alturas[width], area: alturas[width], fora: 0 });
  }
  await area(page).scrollIntoViewIfNeeded();
  await expect.poll(() => vigia.externas.map(e => e.url)).toEqual([CFG.mapaIncorporado]);
  expect(await page.evaluate(() => [window.__eventos.length, localStorage.length + sessionStorage.length, document.cookie]), 'o mapa não gera evento nem autorização').toEqual([0, 0, '']);
  // Convite único, sem nota nem depoimento, com destino diferente do perfil
  const rodape = page.locator('footer'), avaliar = page.getByRole('link', { name: 'Avaliar o escritório no Google (abre em nova aba)' });
  await expect(avaliar).toHaveCount(1);
  await expect(page.locator('#avaliacoes')).toContainText('A avaliação é opcional e pública. Evite citar dados pessoais, documentos ou detalhes do seu caso.');
  await expect(rodape.getByRole('link', { name: 'Perfil do escritório no Google' })).toHaveAttribute('href', CFG.perfilGoogle);
  expect(await page.locator('body').innerText()).not.toMatch(/★|estrelas|depoimento/i);
  for (const t of [CFG.endereco.logradouro, CFG.endereco.bairro, CFG.endereco.cep, CFG.horario.texto]) await expect(rodape).toContainText(t);
});

test('mapa pelo teclado', async ({ page }) => {
  await page.goto('/privacidade');
  await botao(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('iframe')).toHaveCount(1);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.tagName)).toBe('IFRAME');
});

// Sem JavaScript, endereço, rotas e avaliação são conferidos em todas as páginas: testes/apoio/sem-script.mjs
test('a inicial mantém o mapa do Brasil e a área de contato', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#atendimento img[alt^="Mapa do Brasil"]')).toHaveCount(1);
  await expect(page.locator('#contato #contato-direto')).toHaveCount(1);
  await expect(page.locator('#contato dl')).toContainText(CFG.endereco.logradouro);
});

test('destinos dos botões', async ({ page }) => {
  await page.goto('/');
  await expect(direto(page)).toHaveAttribute('href', URL_WHATSAPP);
  const link = nome => page.locator('footer').getByRole('link', { name: nome });
  const rota = new URL(await link(/rota no Google Maps/).getAttribute('href'));
  expect([rota.origin + rota.pathname, rota.searchParams.get('destination_place_id')]).toEqual(['https://www.google.com/maps/dir/', CFG.googlePlaceId]);
  expect(await link(/rota no Waze/).getAttribute('href')).toBe(`https://waze.com/ul?ll=${CFG.latitude},${CFG.longitude}&navigate=yes`);
  const avaliar = link(/Avaliar o escritório no Google/);
  expect(await avaliar.getAttribute('href')).toBe(`https://search.google.com/local/writereview?placeid=${CFG.googlePlaceId}`);
  for (const l of [link(/rota no Google Maps/), link(/rota no Waze/), avaliar]) { await expect(l).toHaveAttribute('target', '_blank'); await expect(l).toHaveAttribute('rel', 'noopener noreferrer'); }
});

test('dados estruturados do escritório', async ({ page }) => {
  await page.goto('/');
  const d = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(t => JSON.parse(t)).find(x => x['@type'] === 'LegalService');
  expect(d).toMatchObject({ name: 'Justiniano Advocacia e Consultoria', telephone: '+551148133970', geo: { latitude: CFG.latitude, longitude: CFG.longitude }, address: { streetAddress: 'Av. Prudente de Moraes, 1092 - Jardim do Estádio', addressLocality: 'Itu', addressRegion: 'SP', postalCode: '13309-300' }, openingHoursSpecification: { opens: '09:00', closes: '18:00' } });
  expect(d.openingHoursSpecification.dayOfWeek).toHaveLength(5);
  expect(d.areaServed.map(a => a.name)).toEqual(expect.arrayContaining(['Itu', 'Salto', 'Indaiatuba']));
});
