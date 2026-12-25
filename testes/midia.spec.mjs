// Consentimento e mídia com identificadores fictícios, em cópias do site. Nenhum provedor real é acessado.
import { test as base, expect, PAGINAS, DADOS, abrirWhatsapp, abrirTriagem } from './apoio/base.mjs';
import AxeBuilder from '@axe-core/playwright';

// Provedor simulado: guarda um cookie e transforma cada conversão ou evento permitido em uma requisição
const PROVEDOR = `(function(){var L=window.dataLayer,ver=function(a){a=Array.prototype.slice.call(a.length!==undefined?a:[a]);
if(a[0]==='event'&&a[1]==='conversion'||a[0]&&a[0].event==='whatsapp_tentativa')new Image().src='https://www.googleadservices.com/conv?d='+encodeURIComponent(JSON.stringify(a))};
L.slice().forEach(ver);var p=L.push;L.push=function(x){p.apply(L,arguments);ver(x)};document.cookie='_gcl_au=teste; path=/'})()`;
const responder = async rota => {
  const u = rota.request().url();
  if (/gtm\.js|gtag\/js/.test(u)) await rota.fulfill({ contentType: 'text/javascript', body: PROVEDOR });
  else if (/conv\?|facebook\.com\/tr/.test(u)) await rota.fulfill({ contentType: 'image/gif', body: '' });
  else return false;
  return true;
};
const test = base.extend({
  provedor: async ({}, use) => { await use(responder); },
  midia: async ({ vigia }, use) => {
    const por = re => vigia.externas.filter(x => re.test(x.url));
    await use({ todas: () => por(/^https:\/\/(?!(wa\.me|www\.instagram\.com|share\.google)\/)/), google: () => por(/conv\?/), meta: () => por(/facebook\.com\/tr/), scripts: () => por(/gtm\.js|gtag\/js/) });
  },
});
const pag = nome => PAGINAS.find(p => p.nome === nome);
const direto = page => page.locator('#contato-direto a').first();
const estado = page => page.locator('#midia-estado');
const intervalo = page => page.waitForTimeout(1050); // toques em menos de um segundo são a mesma tentativa
const fecharAviso = async page => { await expect(page.locator('#aviso-wa-acoes')).toBeVisible(); await page.click('#aviso-wa-fechar'); };

for (const [largura, nome] of [[1280, 'inventario'], [390, 'index'], [320, 'regularizacao-de-imoveis']]) test.describe(`${nome} em ${largura} px`, () => {
  test.use({ viewport: { width: largura, height: 800 } });
  const p = pag(nome);

  test('nada sai antes da escolha nem depois da recusa', async ({ page, midia }) => {
    await page.goto(p.rota);
    const painel = page.locator('#midia-escolha');
    await expect(painel).toBeVisible();
    const [recusar, aceitar] = [await page.locator('#midia-recusar').boundingBox(), await page.locator('#midia-aceitar').boundingBox()];
    expect(Math.abs(recusar.width - aceitar.width), 'mesmo destaque').toBeLessThan(1);
    expect([recusar.height, recusar.y]).toEqual([aceitar.height, aceitar.y]);
    // O painel não cobre o contato: o toque funciona e o aviso do WhatsApp tem prioridade
    await abrirWhatsapp(page, largura < 768 ? page.locator('.barra a[href*="wa.me"]') : page.locator('#inicio a[href*="wa.me"]').first(), p);
    await expect(page.locator('#aviso-wa-acoes')).toBeVisible();
    await expect(painel).toBeHidden();
    await page.click('#aviso-wa-fechar');
    await expect(painel).toBeVisible();
    await page.focus('#midia-aceitar');
    await page.keyboard.press('Escape');
    await expect(painel, 'Esc não vale como escolha').toBeVisible();
    expect(midia.todas()).toEqual([]);
    await page.focus('#midia-recusar');
    await page.keyboard.press('Enter');
    await expect(painel).toBeHidden();
    await expect(estado(page)).toHaveText('Não autorizada');
    await intervalo(page);
    await abrirWhatsapp(page, direto(page), p);
    await page.reload();
    await expect(painel).toBeHidden();
    await abrirWhatsapp(page, direto(page), p);
    await page.waitForTimeout(200);
    expect(midia.todas()).toEqual([]);
    expect(await page.context().cookies()).toEqual([]);
  });

  test('aceite: uma tentativa por visita, sem dados e sem conversão confirmada', async ({ page, midia, variante }) => {
    await page.goto(p.rota);
    await abrirWhatsapp(page, direto(page), p);
    await fecharAviso(page);
    await page.click('#midia-aceitar');
    await expect(estado(page)).toHaveText('Autorizada');
    await expect.poll(() => midia.scripts().length).toBe(1);
    await page.waitForTimeout(200);
    expect(midia.google().length + midia.meta().length, 'nada retroativo').toBe(0);
    await intervalo(page);
    await abrirWhatsapp(page, direto(page), p);
    await page.waitForTimeout(200);
    expect(midia.google().length + midia.meta().length, 'a repetição não é enviada').toBe(0);
    await page.goto(p.rota + '?utm_source=joao&gclid=abc#contato');
    await expect(estado(page)).toHaveText('Autorizada');
    await abrirTriagem(page);
    await page.fill('#f-nome', DADOS.nome);
    await direto(page).dblclick();
    await expect.poll(() => [midia.google().length, midia.meta().length]).toEqual([1, 1]);
    await page.waitForTimeout(300);
    expect([midia.google().length, midia.meta().length], 'sem contagem dupla').toEqual([1, 1]);
    const meta = midia.meta()[0], q = new URL(meta.url).searchParams;
    expect([...q.keys()]).toEqual(['id', 'ev', 'cd[posicao]', 'cd[origem]', 'noscript']);
    expect(q.get('ev')).toBe('TentativaWhatsApp');
    expect(meta.cabecalhos.referer).toBeUndefined();
    const enviado = midia.todas().map(x => decodeURIComponent(x.url) + (x.cabecalhos.referer ?? '')).join('\n');
    expect(enviado).not.toMatch(/joao|gclid|inventario|regulariza|Direito|Olá|5511|Sintética/i);
    const camada = await page.evaluate(() => JSON.stringify(window.dataLayer.map(a => a.length !== undefined ? [...a] : a)));
    expect(camada + enviado, 'o navegador não confirma contato').not.toMatch(/generate_lead|qualify_lead|confirmad|"(Lead|Contact|Schedule)"|ev=(Lead|Contact)/);
    expect(camada).toContain('"ad_personalization":"denied"');
    expect(camada).not.toMatch(/Olá|joao|Sintética/);
    if (variante === 'ads') { expect(camada).toContain('"send_page_view":false'); expect(camada).toMatch(/"page_location":"http:\/\/localhost:\d+\/"/); }
    else expect(camada).toContain('customScripts');
    // 404 e aviso de privacidade só oferecem a gestão da escolha
    const antes = midia.todas().length;
    for (const outra of ['404', 'privacidade']) {
      await page.goto(pag(outra).rota);
      await abrirWhatsapp(page, page.locator('footer a[href*="wa.me"]').first(), pag(outra));
      await expect(page.locator('#midia-gerir')).toBeVisible();
    }
    expect(midia.todas()).toHaveLength(antes);
  });

  test('revogação: preserva o rascunho, apaga cookies e vale para outra aba', async ({ page, context, midia }) => {
    await page.goto(p.rota);
    await page.click('#midia-aceitar');
    await expect.poll(async () => (await context.cookies()).map(c => c.name)).toContain('_gcl_au');
    await abrirTriagem(page);
    await page.fill('#f-nome', DADOS.nome);
    await page.click('#midia-gerir');
    await expect(page.locator('#midia-titulo')).toBeFocused();
    await page.click('#midia-recusar');
    await expect(page.locator('#midia-recarregar')).toBeVisible();
    await expect(page.locator('#f-nome')).toHaveValue(DADOS.nome);
    let antes = midia.todas().length;
    await abrirWhatsapp(page, direto(page), p);
    await page.waitForTimeout(200);
    expect(midia.todas()).toHaveLength(antes);
    expect(await context.cookies()).toEqual([]);
    await page.click('#aviso-wa-fechar');
    await Promise.all([page.waitForEvent('load'), page.click('#midia-recarregar')]);
    expect(await page.evaluate(() => typeof window.dataLayer)).toBe('undefined');
    // Aceita de novo e revoga em outra aba
    await page.click('#midia-gerir');
    await page.click('#midia-aceitar');
    await expect(estado(page)).toHaveText('Autorizada');
    const outra = await context.newPage();
    await outra.goto('/usucapiao');
    await expect(estado(outra)).toHaveText('Autorizada');
    await expect.poll(() => midia.scripts().length).toBeGreaterThanOrEqual(3);
    antes = midia.todas().length;
    await outra.click('#midia-gerir');
    await Promise.all([page.waitForEvent('load'), outra.waitForEvent('load'), outra.click('#midia-recusar')]);
    await expect(estado(page)).toHaveText('Não autorizada');
    await abrirWhatsapp(page, direto(page), p);
    await abrirWhatsapp(outra, direto(outra), pag('usucapiao'));
    await page.waitForTimeout(200);
    expect(midia.todas()).toHaveLength(antes);
  });

  test('painel acessível e dentro da tela', async ({ page }) => {
    await page.goto(p.rota);
    await expect(page.locator('#midia-escolha')).toBeInViewport({ ratio: 1 });
    expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  });
});

test.describe('falhas simuladas', () => {
  const p = pag('usucapiao');
  test.describe('provedor fora do ar', () => {
    test.use({ provedor: null, errosEsperados: { lista: [/ERR_BLOCKED_BY_CLIENT.*googletagmanager/, /ERR_BLOCKED_BY_CLIENT.*facebook/] } });
    test('o contato continua', async ({ page }) => {
      await page.goto(p.rota);
      await page.click('#midia-aceitar');
      await abrirWhatsapp(page, direto(page), p);
      await expect(page.locator('#aviso-wa-texto')).toContainText('Falta enviar');
    });
  });
  test.describe('midia.js bloqueado', () => {
    test.use({ errosEsperados: { lista: [/ERR_FAILED \(.*\/assets\/midia\./, /recurso: \/assets\/midia\./] } });
    test('sem painel, sem envio e com contato', async ({ page, midia }) => {
      await page.route(/\/assets\/midia\./, r => r.abort());
      await page.goto(p.rota);
      await expect(page.locator('#midia-escolha')).toBeHidden();
      await expect(page.locator('#midia-gerir')).toBeHidden();
      await abrirWhatsapp(page, direto(page), p);
      expect(midia.todas()).toEqual([]);
    });
  });
  test.describe('sem JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('sem painel, sem envio e com contato', async ({ page, midia }) => {
      await page.goto(p.rota);
      await expect(page.locator('#midia-escolha')).toBeHidden();
      await abrirWhatsapp(page, direto(page), p);
      expect(midia.todas()).toEqual([]);
    });
  });
});
