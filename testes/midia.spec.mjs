// Consentimento, eventos e newsletter com identificadores fictícios, em cópias do site. Nenhum provedor real é acessado.
// Variante "ads": gtag direto (GA4 + Ads) em modo avançado, Pixel e modal. Variante "gtm": Tag Manager em modo básico e Pixel.
import { createHash } from 'node:crypto';
import { test as base, expect, PAGINAS, DADOS, abrirWhatsapp, abrirTriagem } from './apoio/base.mjs';
import AxeBuilder from '@axe-core/playwright';

const GOOGLE = `document.cookie='_ga=teste; path=/';document.cookie='_gcl_au=teste; path=/'`;
const META = `(function(){var f=window.fbq,ver=function(a){a=[].slice.call(a);if(/^track/.test(a[0]))new Image().src='https://www.facebook.com/tr?ev='+a[1]+'&eid='+a[3].eventID+'&cd='+encodeURIComponent(JSON.stringify(a[2]))};
f.queue.forEach(ver);f.callMethod=function(){ver(arguments)};document.cookie='_fbp=fb.1.1700000000000.99; path=/'})()`;
const responder = async rota => {
  const u = rota.request().url();
  if (/gtm\.js|gtag\/js/.test(u)) await rota.fulfill({ contentType: 'text/javascript', body: GOOGLE });
  else if (/fbevents\.js/.test(u)) await rota.fulfill({ contentType: 'text/javascript', body: META });
  else if (/facebook\.com\/tr/.test(u)) await rota.fulfill({ contentType: 'image/gif', body: '' });
  else return false;
  return true;
};
const test = base.extend({
  provedor: async ({}, use) => { await use(responder); },
  midia: async ({ vigia, context }, use) => {
    const api = [];
    let resposta = { status: 200, body: '{"ok":true}' };
    await context.route('**/api/**', r => { api.push({ rota: new URL(r.request().url()).pathname, corpo: r.request().postDataJSON() }); return r.fulfill({ contentType: 'application/json', ...resposta }); });
    const por = re => vigia.externas.filter(x => re.test(x.url));
    await use({
      api, responder: r => { resposta = r; },
      todas: () => por(/^https:\/\/(?!(wa\.me|www\.instagram\.com|share\.google)\/)/), google: () => por(/googletagmanager/), scriptMeta: () => por(/fbevents/),
      meta: () => por(/facebook\.com\/tr/).map(x => { const q = new URL(x.url).searchParams; return { ev: q.get('ev'), id: q.get('eid'), cd: JSON.parse(q.get('cd')) }; }),
    });
  },
});
const pag = nome => PAGINAS.find(p => p.nome === nome);
const direto = page => page.locator('#contato-direto a').first();
const estado = page => page.locator('#midia-estado');
const camada = page => page.evaluate(() => (window.dataLayer ?? []).map(a => a.length !== undefined ? [...a] : a));
/** Eventos vistos pelo Google, na forma do gtag ou do Tag Manager */
const eventosGoogle = async page => (await camada(page)).map(a => Array.isArray(a) ? (a[0] === 'event' ? { nome: a[1], ...a[2] } : null) : a.event && a.event !== 'gtm.js' ? { nome: a.event, ...a } : null).filter(Boolean);
const consentimentos = async page => (await camada(page)).filter(a => Array.isArray(a) && a[0] === 'consent').map(a => ({ tipo: a[1], ...a[2] }));
const NEGADO = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' };
const espera = page => page.waitForTimeout(250);

for (const [largura, nome] of [[1280, 'usucapiao'], [390, 'index'], [320, 'regularizacao-de-imoveis']]) test.describe(`${nome} em ${largura} px`, () => {
  test.use({ viewport: { width: largura, height: 800 } });
  const p = pag(nome);

  test('padrão negado; rejeitar mantém tudo negado, sem cookies nem Meta', async ({ page, midia, variante }) => {
    await page.route(/gtag\/js|gtm\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' })); // sem consentimento, o Google real não grava cookies
    await page.goto(p.rota + '?utm_source=google&gclid=abc');
    const painel = page.locator('#midia-escolha');
    await expect(painel).toBeInViewport({ ratio: 1 });
    const [r, a] = [await page.locator('#midia-recusar').boundingBox(), await page.locator('#midia-aceitar').boundingBox()];
    expect(Math.abs(r.width - a.width), 'mesmo destaque').toBeLessThan(1);
    expect([r.height, r.y]).toEqual([a.height, a.y]);
    if (variante === 'ads') {
      const c = await camada(page);
      expect(JSON.stringify(c), 'gclid só com aceite').not.toContain('gclid');
      expect(c[0].slice(0, 2), 'o padrão vem antes de tudo').toEqual(['consent', 'default']);
      expect(c[0][2]).toEqual(NEGADO);
    } else expect(await page.evaluate(() => typeof window.dataLayer), 'modo básico: nada carrega').toBe('undefined');
    // O banner não cobre o contato, e o aviso do WhatsApp tem prioridade
    await abrirWhatsapp(page, largura < 768 ? page.locator('.barra a[href*="wa.me"]') : page.locator('#inicio a[href*="wa.me"]').first(), p);
    await expect(page.locator('#aviso-wa-acoes')).toBeVisible();
    await expect(painel).toBeHidden();
    await page.click('#aviso-wa-fechar');
    await page.focus('#midia-aceitar');
    await page.keyboard.press('Escape');
    await expect(painel, 'Esc não vale como escolha').toBeVisible();
    await page.click('#midia-recusar');
    await expect(estado(page)).toHaveText('só os necessários');
    await page.reload();
    await expect(painel).toBeHidden();
    await espera(page);
    for (const c of await consentimentos(page)) expect(c).toMatchObject(NEGADO);
    expect(midia.scriptMeta()).toEqual([]);
    expect(midia.api).toEqual([]);
    if (variante === 'gtm') expect(midia.google()).toEqual([]);
    else expect((await eventosGoogle(page)).filter(e => e.send_to === 'AW-000000000'), 'sem remarketing').toEqual([]);
    expect(await page.context().cookies()).toEqual([]);
    expect(await page.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)))).toEqual(['justiniano:consentimento']);
  });

  test('aceitar tudo: página e tentativa contadas uma vez, com o mesmo event_id no Pixel e na CAPI', async ({ page, midia, variante }) => {
    await page.goto(p.rota + '?utm_source=google&email=joao@exemplo.com');
    await page.click('#midia-aceitar');
    await expect(estado(page)).toHaveText('tudo aceito');
    const visita = nome === 'index' ? ['PageView'] : ['PageView', 'ViewContent'];
    await expect.poll(() => midia.meta().map(m => m.ev)).toEqual(visita);
    expect((await consentimentos(page)).at(-1)).toMatchObject({ ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
    await abrirTriagem(page);
    await page.fill('#f-nome', DADOS.nome);
    await direto(page).dblclick();
    await expect.poll(() => midia.api.length).toBe(1);
    await espera(page);
    const lead = midia.meta().filter(m => m.ev === 'Lead');
    expect(lead).toHaveLength(1);
    expect(midia.api).toHaveLength(1);
    expect(midia.api[0]).toMatchObject({ rota: '/api/tracking/meta-capi', corpo: { event_name: 'Lead', event_id: lead[0].id, consentimento_marketing: true, fbp: 'fb.1.1700000000000.99', custom_data: { method: 'whatsapp', lead_status: 'tentativa' } } });
    const g = await eventosGoogle(page);
    const conta = n => g.filter(e => e.nome === n && e.send_to !== 'AW-000000000').length;
    expect([conta('page_view'), conta('view_item'), conta('generate_lead')]).toEqual([1, nome === 'index' ? 0 : 1, 1]);
    if (variante === 'ads') {
      expect(g.filter(e => e.nome === 'conversion')).toEqual([expect.objectContaining({ send_to: 'AW-000000000/rotuloTeste', transaction_id: lead[0].id })]);
      expect(g.filter(e => e.nome === 'page_view' && e.send_to === 'AW-000000000'), 'remarketing').toHaveLength(1);
    }
    expect(JSON.stringify([await camada(page), midia.api]), 'parâmetro desconhecido e texto digitado ficam de fora').not.toMatch(/joao|Sintética|Olá/);
  });

  test('retirar: preserva o rascunho, apaga cookies e vale para outra aba', async ({ page, context, midia }) => {
    await page.goto(p.rota + '?utm_source=google');
    await page.click('#midia-aceitar');
    await expect.poll(async () => (await context.cookies()).map(c => c.name).sort()).toEqual(['_fbp', '_ga', '_gcl_au']);
    await abrirTriagem(page);
    await page.fill('#f-nome', DADOS.nome);
    await page.click('#midia-gerir');
    await expect(page.locator('#midia-titulo')).toBeFocused();
    await page.click('#midia-recusar');
    await expect(page.locator('#midia-recarregar')).toBeVisible();
    await expect(page.locator('#f-nome')).toHaveValue(DADOS.nome);
    const antes = midia.meta().length;
    await abrirWhatsapp(page, direto(page), p);
    await espera(page);
    expect(midia.meta()).toHaveLength(antes);
    expect(midia.api).toEqual([]);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem('justiniano:origem'))).toBeNull();
    await page.click('#aviso-wa-fechar');
    await Promise.all([page.waitForEvent('load'), page.click('#midia-recarregar')]);
    await page.click('#midia-gerir');
    await page.click('#midia-aceitar');
    const outra = await context.newPage();
    await outra.goto('/inventario');
    await expect(estado(outra)).toHaveText('tudo aceito');
    await outra.click('#midia-gerir');
    await Promise.all([page.waitForEvent('load'), outra.waitForEvent('load'), outra.click('#midia-recusar')]);
    await expect(estado(page)).toHaveText('só os necessários');
  });

  test('banner e newsletter acessíveis e sem transbordo', async ({ page }) => {
    await page.goto(p.rota);
    await page.click('#midia-escolha summary');
    await expect(page.locator('#midia-salvar')).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
});

test('preferências: só analytics não liga marketing', async ({ page, midia }) => {
  await page.goto('/usucapiao?utm_source=google&gclid=abc&fbclid=def');
  await page.click('#midia-escolha summary');
  await expect(page.locator('#midia-analytics')).not.toBeChecked();
  await expect(page.locator('#midia-marketing')).not.toBeChecked();
  await page.check('#midia-analytics');
  await page.click('#midia-salvar');
  await expect(estado(page)).toHaveText('necessários e analytics');
  await espera(page);
  expect((await consentimentos(page)).at(-1)).toMatchObject({ ...NEGADO, analytics_storage: 'granted' });
  expect(midia.scriptMeta()).toEqual([]);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('justiniano:origem'))).origem, 'sem gclid nem fbclid').toEqual({ utm_source: 'google' });
});

test('inventário: mesmo com aceite, sem Pixel, CAPI ou personalização', async ({ page, midia }) => {
  await page.goto('/inventario');
  await page.click('#midia-aceitar');
  await abrirWhatsapp(page, direto(page), pag('inventario'));
  await espera(page);
  expect(midia.scriptMeta()).toEqual([]);
  expect(midia.api).toEqual([]);
  expect((await consentimentos(page)).at(-1)).toMatchObject({ ad_personalization: 'denied', ad_user_data: 'denied', ad_storage: 'granted' });
  expect((await eventosGoogle(page)).filter(e => e.nome === 'page_view' && e.send_to === 'AW-000000000')).toEqual([]);
});

test('404 e aviso de privacidade só oferecem a gestão da escolha', async ({ page, midia }) => {
  for (const n of ['404', 'privacidade']) {
    await page.goto(pag(n).rota);
    await expect(page.locator('#midia-gerir')).toBeVisible();
    await expect(page.locator('#midia-escolha')).toBeHidden();
  }
  expect(midia.todas()).toEqual([]);
});

test('rolagem e telefone contam uma vez', async ({ page, midia }) => {
  await page.goto('/usucapiao');
  await page.click('#midia-aceitar');
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  for (const y of [0.6, 0.95, 0.1, 0.97]) { await page.evaluate(v => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * v), y); await page.waitForTimeout(80); }
  const tel = page.locator('#contato-direto a[href^="tel:"]');
  await tel.click(); await tel.click();
  await expect.poll(() => midia.meta().map(m => m.ev)).toEqual(['PageView', 'ViewContent', 'Scroll50', 'Scroll90', 'Lead']);
  expect(midia.meta().at(-1).cd.method).toBe('telefone');
});

test.describe('relógio controlado', () => {
  test('tempo de 60 segundos conta uma vez', async ({ page, midia }) => {
    await page.clock.install();
    await page.goto('/usucapiao');
    await page.click('#midia-aceitar');
    await page.clock.runFor(125_000);
    await expect.poll(() => midia.meta().filter(m => m.ev === 'Tempo60s').length).toBe(1);
  });
  test('modal: só ao sair, depois de 30 s, uma vez a cada 30 dias', async ({ page, variante }) => {
    test.skip(variante !== 'ads', 'modal ligado só nesta variante');
    await page.clock.install();
    await page.goto('/usucapiao');
    const sair = () => page.evaluate(() => { document.dispatchEvent(new MouseEvent('mouseout', { clientY: -1, relatedTarget: null })); });
    const modal = page.locator('#newsletter-modal');
    await page.clock.runFor(31_000);
    await sair();
    await expect(modal, 'não cobre o banner').toBeHidden();
    await page.click('#midia-recusar');
    await page.reload();
    await sair();
    await expect(modal, 'cedo demais').toBeHidden();
    await page.clock.runFor(31_000);
    await sair();
    await expect(modal).toBeVisible();
    expect((await new AxeBuilder({ page }).include('#newsletter-modal').analyze()).violations.map(v => v.id)).toEqual([]);
    await modal.getByRole('button', { name: 'Fechar' }).click();
    await page.reload();
    await page.clock.runFor(31_000);
    await sair();
    await expect(modal).toBeHidden();
  });
});

test.describe('newsletter', () => {
  const form = page => page.locator('#newsletter form');
  const preencher = async page => { await form(page).getByLabel('E-mail', { exact: true }).fill('Ana.Souza@Gmail.com'); await form(page).getByLabel('Nome').fill('Ana'); await form(page).getByRole('checkbox').check(); };
  const enviar = page => form(page).getByRole('button', { name: 'Receber conteúdos' }).click();

  test.describe('com uma falha simulada do provedor', () => {
    test.use({ errosEsperados: { lista: [/502.*\/api\/newsletter\/subscribe/] } });
    test('primeiro e último toque nos campos ocultos; Lead só depois do 200', async ({ page, midia, variante }) => {
      await page.goto('/?utm_source=google&utm_campaign=itu&gclid=abc');
      await page.click('#midia-aceitar');
      await expect(estado(page)).toHaveText('tudo aceito');
      await page.goto('/usucapiao?utm_source=instagram');
      await expect(form(page).locator('input[name="primeira_utm_source"]')).toHaveValue('google');
      await expect(form(page).locator('input[name="ultima_utm_source"]')).toHaveValue('instagram');
      await expect.poll(() => midia.meta().length).toBeGreaterThan(0);
      await enviar(page);
      await expect(form(page).getByRole('status')).toContainText('Confira o e-mail');
      await expect(form(page).getByLabel('E-mail', { exact: true })).toBeFocused();
      await form(page).getByLabel('E-mail', { exact: true }).fill('ana@exemplo.com');
      await enviar(page);
      await expect(form(page).getByRole('status')).toContainText('Marque a autorização');
      await preencher(page);
      midia.responder({ status: 502, body: '{}' });
        await enviar(page);
      await expect(form(page).getByRole('status')).toContainText('Não foi possível');
      expect(midia.meta().filter(m => m.ev === 'Lead'), 'falha não conta').toEqual([]);
      midia.responder({ status: 200, body: '{"ok":true}' });
      await enviar(page);
      await expect(form(page).getByRole('status')).toContainText('Cadastro recebido');
      await expect.poll(() => midia.meta().filter(m => m.ev === 'Lead').length).toBe(1);
      const c = midia.api.at(-1).corpo, lead = midia.meta().find(m => m.ev === 'Lead');
      expect(midia.api.map(a => a.rota)).toEqual(['/api/newsletter/subscribe', '/api/newsletter/subscribe']); // a CAPI sai do servidor
      expect(c).toMatchObject({ email: 'ana.souza@gmail.com', event_id: lead.id, consentimento_marketing: true, atribuicao: { primeira: { utm_source: 'google', utm_campaign: 'itu', gclid: 'abc' }, ultima: { utm_source: 'instagram' } } });
      const tudo = JSON.stringify(await camada(page));
      expect(tudo, 'conversão otimizada em SHA-256').toContain(createHash('sha256').update('anasouza@gmail.com').digest('hex'));
      expect(tudo).not.toMatch(/gmail\.com/);
      expect(tudo).toContain(variante === 'gtm' ? '"user_data"' : '"cadastro_confirmado"');
    });
  });

  test('sem consentimento: cadastra, mas não avisa as plataformas', async ({ page, midia }) => {
    await page.goto('/usucapiao');
    await page.click('#midia-recusar');
    await preencher(page);
    await enviar(page);
    await expect(form(page).getByRole('status')).toContainText('Cadastro recebido');
    expect(midia.api[0].corpo.consentimento_marketing).toBe(false);
    expect(midia.scriptMeta()).toEqual([]);
    expect(JSON.stringify(await camada(page))).not.toContain('sha256_email');
  });
});

test.describe('falhas simuladas', () => {
  const p = pag('usucapiao');
  test.describe('provedores fora do ar', () => {
    test.use({ provedor: null, errosEsperados: { lista: [/ERR_BLOCKED_BY_CLIENT.*googletagmanager/, /ERR_BLOCKED_BY_CLIENT.*facebook/] } });
    test('o contato continua', async ({ page }) => {
      await page.goto(p.rota);
      await page.click('#midia-aceitar');
      await abrirWhatsapp(page, direto(page), p);
      await expect(page.locator('#aviso-wa-texto')).toContainText('Falta enviar');
    });
  });
  test.describe('rastreamento.js bloqueado', () => {
    test.use({ errosEsperados: { lista: [/ERR_FAILED \(.*\/assets\/rastreamento\./, /recurso: \/assets\/rastreamento\./] } });
    test('sem banner, sem envio e com contato', async ({ page, midia }) => {
      await page.route(/\/assets\/rastreamento\./, r => r.abort());
      await page.goto(p.rota);
      for (const id of ['#midia-escolha', '#midia-gerir', '#newsletter']) await expect(page.locator(id)).toBeHidden();
      await abrirWhatsapp(page, direto(page), p);
      expect(midia.todas()).toEqual([]);
    });
  });
  test.describe('sem JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('sem banner, sem envio e com contato', async ({ page, midia }) => {
      await page.goto(p.rota);
      for (const id of ['#midia-escolha', '#newsletter']) await expect(page.locator(id)).toBeHidden();
      await abrirWhatsapp(page, direto(page), p);
      expect(midia.todas()).toEqual([]);
    });
  });
});
