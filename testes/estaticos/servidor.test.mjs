// Worker testado sem rede: fetch simulado, dados e chaves fictícios
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import worker from '../../servidor/index.ts';
import { limparOrigem } from '../../src/compartilhado/regras.ts';

const SITE = 'https://site.teste', ID = '11111111-2222-4333-8444-555555555555';
const META = { PUBLIC_META_PIXEL_ID: '000000000000000', META_CAPI_ACCESS_TOKEN: 'token-ficticio' };
const EMAIL = { EMAIL_MARKETING_PROVIDER: 'brevo', EMAIL_MARKETING_API_KEY: 'chave-ficticia-us1', EMAIL_MARKETING_LIST_ID: '7' };
const h = t => createHash('sha256').update(t).digest('hex');
let chamadas, responder;
beforeEach(() => {
  chamadas = []; responder = () => new Response('{}');
  globalThis.fetch = async (url, o) => { chamadas.push({ url: String(url), metodo: o.method, h: o.headers, corpo: JSON.parse(o.body) }); return responder(String(url)); };
  console.error = () => {};
});
async function chamar(rota, corpo, env = {}, extra = {}) {
  const espera = [];
  const r = await worker.fetch(new Request(SITE + rota, { method: 'POST', body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo), headers: { origin: SITE, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.1', 'user-agent': 'Teste', ...extra } }), env, { waitUntil: p => espera.push(p) });
  await Promise.all(espera);
  return r;
}
const CAPI = '/api/tracking/meta-capi', NEWS = '/api/newsletter/subscribe';
const lead = { event_name: 'Lead', event_id: ID, pagina: 'usucapiao', consentimento_marketing: true, custom_data: { method: 'whatsapp', relato: 'texto livre' }, fbp: 'fb.1.1700000000000.123' };
const cadastro = { email: ' Pessoa@Exemplo.com ', nome: 'Ana Souza', tema: 'usucapiao', aceite: true, site_url: '', ms: 5000, pagina: 'usucapiao', event_id: ID, consentimento_marketing: true, atribuicao: { primeira: { utm_source: 'google', cpf: '1' }, ultima: { utm_source: 'instagram', gclid: 'abc' } } };

test('recusas comuns às duas rotas', async () => {
  const env = { ...META, ...EMAIL };
  for (const rota of [CAPI, NEWS]) {
    assert.equal((await worker.fetch(new Request(SITE + rota), env, {})).status, 405);
    assert.equal((await chamar(rota, {}, env, { origin: 'https://outro.teste' })).status, 403);
    assert.equal((await chamar(rota, {}, env, { 'content-type': 'text/plain' })).status, 415);
    assert.equal((await chamar(rota, 'x{', env)).status, 400);
    assert.equal((await chamar(rota, { a: 'x'.repeat(9000) }, env)).status, 413);
    assert.equal((await chamar(rota, {}, { ...env, LIMITE: { limit: async () => ({ success: false }) } })).status, 429);
  }
  assert.equal((await chamar('/api/outra', {}, env)).status, 404);
  assert.equal(chamadas.length, 0);
});
test('CAPI: mesmo event_id, só campos conhecidos, token fora do endereço', async () => {
  assert.equal((await chamar(CAPI, lead, { ...META, META_CAPI_TEST_EVENT_CODE: 'TEST1' })).status, 202);
  const [c] = chamadas, e = c.corpo.data[0];
  assert.equal(c.url, 'https://graph.facebook.com/v26.0/000000000000000/events');
  assert.equal(c.corpo.test_event_code, 'TEST1');
  assert.equal(e.event_id, ID);
  assert.equal(e.event_source_url, SITE + '/usucapiao');
  assert.deepEqual(e.custom_data, { method: 'whatsapp' });
  assert.deepEqual(e.user_data, { client_ip_address: '192.0.2.1', client_user_agent: 'Teste', fbp: 'fb.1.1700000000000.123' });
});
test('CAPI: sem aceite, evento desconhecido, página de inventário ou sem segredo, nada sai', async () => {
  assert.equal((await chamar(CAPI, { ...lead, consentimento_marketing: false }, META)).status, 403);
  assert.equal((await chamar(CAPI, { ...lead, event_name: 'Purchase' }, META)).status, 400);
  await chamar(CAPI, { ...lead, pagina: 'inventario' }, META);
  assert.equal((await chamar(CAPI, lead, {})).status, 204);
  assert.equal(chamadas.length, 0);
});
test('newsletter: cadastra, depois envia o Lead com e-mail e nome em SHA-256', async () => {
  const r = await chamar(NEWS, cadastro, { ...META, ...EMAIL });
  assert.equal(r.status, 200);
  assert.deepEqual(chamadas.map(c => new URL(c.url).host), ['api.brevo.com', 'graph.facebook.com']);
  assert.deepEqual(chamadas[0].corpo, { email: 'pessoa@exemplo.com', listIds: [7], updateEnabled: true, attributes: { NOME: 'Ana Souza', INTERESSES: 'site, usucapiao', PRIMEIRA_UTM_SOURCE: 'google', ULTIMA_UTM_SOURCE: 'instagram', ULTIMA_GCLID: 'abc' } });
  const e = chamadas[1].corpo.data[0];
  assert.equal(e.event_id, ID);
  assert.deepEqual([e.user_data.em, e.user_data.fn, e.user_data.ln], [[h('pessoa@exemplo.com')], [h('ana')], [h('souza')]]);
  assert.doesNotMatch(JSON.stringify(chamadas[1]), /exemplo\.com|Souza/i);
});
test('newsletter: provedor com erro não gera Lead nem expõe detalhes', async () => {
  responder = () => new Response('{"segredo":"x"}', { status: 401 });
  const r = await chamar(NEWS, cadastro, { ...META, ...EMAIL });
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { erro: 'provedor' });
  assert.equal(chamadas.length, 1);
});
test('newsletter: sem aceite de marketing, a Meta não recebe', async () => {
  assert.equal((await chamar(NEWS, { ...cadastro, consentimento_marketing: false }, { ...META, ...EMAIL })).status, 200);
  assert.equal(chamadas.length, 1);
});
test('newsletter: robô, e-mail inválido, falta de autorização e serviço desligado', async () => {
  for (const [troca, env, status] of [[{ site_url: 'http://x' }, EMAIL, 400], [{ ms: 300 }, EMAIL, 400], [{ ms: undefined }, EMAIL, 400], [{ email: 'a@b' }, EMAIL, 400], [{ email: 'a@b.com\nBcc: x@y.com' }, EMAIL, 400], [{ aceite: false }, EMAIL, 400], [{}, {}, 503], [{}, { ...EMAIL, EMAIL_MARKETING_PROVIDER: 'constructor' }, 503]])
    assert.equal((await chamar(NEWS, { ...cadastro, ...troca }, env)).status, status, JSON.stringify(troca));
  assert.equal(chamadas.length, 0);
});
test('Mailchimp: confirmação dupla; já inscrito não é erro', async () => {
  const env = { ...EMAIL, EMAIL_MARKETING_PROVIDER: 'mailchimp' };
  responder = () => new Response('{"title":"Member Exists"}', { status: 400 });
  assert.equal((await chamar(NEWS, cadastro, env)).status, 200);
  assert.match(chamadas[0].url, /^https:\/\/us1\.api\.mailchimp\.com\/3\.0\/lists\/7\/members/);
  assert.equal(chamadas[0].corpo.status, 'pending');
  responder = () => new Response('{"title":"Invalid Resource"}', { status: 400 });
  assert.equal((await chamar(NEWS, cadastro, env)).status, 502);
});
test('ActiveCampaign e Resend: sequência de chamadas', async () => {
  responder = () => new Response('{"contact":{"id":"42"}}');
  assert.equal((await chamar(NEWS, cadastro, { ...EMAIL, EMAIL_MARKETING_PROVIDER: 'activecampaign', EMAIL_MARKETING_API_URL: 'https://conta.api-us1.com/' })).status, 200);
  assert.deepEqual(chamadas.map(c => new URL(c.url).pathname), ['/api/3/contact/sync', '/api/3/contactLists', '/api/3/notes']);
  assert.deepEqual(chamadas[1].corpo, { contactList: { list: 7, contact: 42, status: 1 } });
  assert.equal((await chamar(NEWS, cadastro, { ...EMAIL, EMAIL_MARKETING_PROVIDER: 'activecampaign', EMAIL_MARKETING_API_URL: 'https://interno.exemplo' })).status, 502);
  chamadas = [];
  assert.equal((await chamar(NEWS, cadastro, { ...EMAIL, EMAIL_MARKETING_PROVIDER: 'resend' })).status, 200);
  assert.deepEqual(chamadas.map(c => new URL(c.url).pathname), ['/contacts', '/contacts/pessoa%40exemplo.com/segments/7']);
});
test('origem: só campos conhecidos, sem marcação e com limite', () => {
  assert.deepEqual(limparOrigem({ utm_source: '<b>x</b>', utm_term: 'á'.repeat(300), email: 'a@b.com', utm_medium: 5 }), { utm_source: 'bxb', utm_term: 'á'.repeat(100) });
});
