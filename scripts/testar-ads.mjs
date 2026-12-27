// Anúncios, do build ao navegador, com IDs FICTÍCIOS e SDKs simulados. Não acessa Google nem Meta. Uso: node --test scripts/testar-ads.mjs
// Cada cenário usa uma cópia em .testes/ com o aviso de privacidade "aprovado" só na cópia; o site verdadeiro continua desligado.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { RAIZ, copiar, rodar, trocar } from '../testes/apoio/copia.mjs';

const HOST = 'www.justiniano.adv.br', SITE = 'https://' + HOST;
const GOOGLE = { id: 'AW-' + '0'.repeat(9), rotuloWhatsApp: 'rotuloZapTeste', rotuloTelefone: 'rotuloTelTeste' }, META = { pixelId: '0'.repeat(15) };
const VAZIO = { google: { id: '', rotuloWhatsApp: '', rotuloTelefone: '' }, meta: { pixelId: '' } };
const PAGINAS = fs.readdirSync(path.join(RAIZ, 'src', 'paginas')).map(f => f.replace('.html', ''));
const DESTINOS = PAGINAS.filter(p => p !== '404' && p !== 'privacidade');
// Identificadores sintéticos, com o formato e o tamanho dos verdadeiros
const CLIQUE = 'TESTE0' + 'a1B2-c3_'.repeat(6), CHAVE = 'justiniano:preferencias', MAPA = JSON.parse(fs.readFileSync(path.join(RAIZ, 'site.config.json'), 'utf8')).mapaIncorporado;
const rota = p => ({ index: '/', 404: '/nao-existe' })[p] ?? '/' + p;

/* ---------- Cópias com anúncios configurados ---------- */
const copias = [];
function montar(nome, ads, { aprovada = true } = {}) {
  const dir = copiar('ads-' + nome); copias.push(dir);
  const arq = path.join(dir, 'site.config.json'), cfg = JSON.parse(fs.readFileSync(arq, 'utf8'));
  cfg.ads = { ...cfg.ads, ...ads }; fs.writeFileSync(arq, JSON.stringify(cfg));
  if (aprovada) {
    const pol = path.join(dir, 'src', 'paginas', 'privacidade.html');
    trocar(pol, '{"situacao":"minuta","dataRevisao":null}', '{"situacao":"aprovada","dataRevisao":"2026-01-15"}');
    fs.writeFileSync(pol, fs.readFileSync(pol, 'utf8').replace(/<strong data-pendente[^>]*>[^<]*<\/strong>/g, 'valor sintético de teste'));
  }
  const build = rodar('build.mjs', dir), dist = path.join(dir, 'dist');
  return { dir, dist, build, verificacao: build.ok ? rodar('verificar.mjs', dir) : build };
}
const lerPag = (s, p) => fs.readFileSync(path.join(s.dist, p + '.html'), 'utf8');
const configDe = h => JSON.parse(h.match(/id="medicao-config"[^>]*>([^<]*)</)?.[1] ?? 'null');

/** O quadro do mapa, só de www.google.com, vale com ou sem anúncios */
const semMapa = csp => { assert.match(csp, /frame-src https:\/\/www\.google\.com;/); return csp.replaceAll(' frame-src https://www.google.com;', ''); };

/* ---------- Site servido por interceptação no host verdadeiro, com a CSP de dist/_headers ---------- */
function cspDe(dist, caminho) {
  let csp = '', regra = '';
  for (const l of fs.readFileSync(path.join(dist, '_headers'), 'utf8').split('\n')) {
    if (/^\S/.test(l)) regra = l.trim();
    else if ((regra === '/*' || regra === SITE + caminho) && /^\s+!? ?Content-Security-Policy/.test(l)) csp = l.includes('! ') ? '' : l.split(/Policy: /)[1];
  }
  return csp;
}
// SDKs simulados: criam cookies e enviam o que receberam, como os verdadeiros. O Pixel lê sozinho endereço e origem.
const SDK_GOOGLE = `(function(){ var fila = window.dataLayer, c = {}, env = function(u, d){ new Image().src = u + '?' + new URLSearchParams(d); }, neutro = {};
  function tratar(a){ a = [].slice.call(a);
    if (a[0] === 'consent') Object.assign(c, a[2]);
    if (a[0] === 'set') Object.assign(neutro, a[1]);
    if (a[0] === 'config' && c.ad_storage === 'granted') document.cookie = '_gcl_au=1.1.teste; path=/; domain=.justiniano.adv.br; secure';
    if (a[0] === 'event' && c.ad_storage === 'granted') env('https://www.googleadservices.com/pagead/conversion', { evento: a[1], send_to: a[2].send_to, url: neutro.page_location, ref: neutro.page_referrer, titulo: neutro.page_title }); }
  fila.slice().forEach(tratar); var push = fila.push; fila.push = function(a){ tratar(a); return push.apply(fila, arguments); }; window.google_tag_manager = {}; })();`;
const SDK_META = `(function(){ var ligado = true, auto = true;
  function tratar(){ var a = [].slice.call(arguments);
    if (a[0] === 'consent') ligado = a[1] !== 'revoke';
    if (a[0] === 'set' && a[1] === 'autoConfig') auto = a[2];
    if (a[0] === 'init') { if (ligado) document.cookie = '_fbp=fb.teste; path=/; domain=.justiniano.adv.br; secure'; if (a[2]) window.__avancada = true; if (auto !== false) window.__auto = true; }
    if (a[0] === 'track' && ligado) new Image().src = 'https://www.facebook.com/tr?' + new URLSearchParams({ ev: a[1], canal: (a[2]||{}).channel || '', dl: location.href, rl: document.referrer }); }
  var f = window.fbq, q = f.queue; f.callMethod = tratar; q.forEach(function(a){ tratar.apply(null, a); }); f.queue = []; })();`;

let navegador;
async function visitante(cenario, { host = HOST, bloqueador = false, js = true, viewport = { width: 390, height: 800 }, fonte, relogio = false, segurar = false } = {}) {
  const ctx = await navegador.newContext({ locale: 'pt-BR', viewport, javaScriptEnabled: js, reducedMotion: 'reduce' }), v = { ctx, externas: [], erros: [], contatos: [], mapas: [] };
  const solto = segurar ? new Promise(ok => { v.soltar = ok; }) : null; // SDKs que demoram a chegar
  if (relogio) await ctx.clock.install();
  await ctx.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.hostname === host) {
      const nome = u.pathname === '/' ? 'index.html' : u.pathname.slice(1), dist = cenario.dist;
      let arq = path.join(dist, nome), status = 200;
      if (!fs.existsSync(arq)) arq += '.html';
      if (!fs.existsSync(arq)) { arq = path.join(dist, '404.html'); status = 404; }
      const tipo = { html: 'text/html; charset=utf-8', js: 'text/javascript', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' }[arq.split('.').at(-1)];
      return r.fulfill({ status, body: fs.readFileSync(arq), headers: { 'content-type': tipo ?? 'application/octet-stream', 'content-security-policy': cspDe(dist, u.pathname), 'referrer-policy': 'strict-origin-when-cross-origin' } });
    }
    if (u.hostname === 'wa.me') { v.contatos.push(u.href); return r.fulfill({ contentType: 'text/html', body: '<title>interceptado</title>' }); }
    if (u.href.startsWith('https://www.google.com/maps/embed?')) { v.mapas.push(u.href); return r.fulfill({ contentType: 'text/html', body: '<title>mapa simulado</title>' }); } // o mapa não é publicidade
    v.externas.push({ url: u.href, host: u.hostname, caminho: u.pathname, q: Object.fromEntries(u.searchParams), referer: r.request().headers().referer ?? '' });
    if (bloqueador) return r.abort('blockedbyclient');
    if (/\/(gtag\/js|fbevents\.js)$/.test(u.pathname)) await solto;
    if (u.pathname === '/gtag/js') return r.fulfill({ contentType: 'text/javascript', body: SDK_GOOGLE });
    if (u.pathname.endsWith('/fbevents.js')) return r.fulfill({ contentType: 'text/javascript', body: SDK_META });
    return r.fulfill({ status: 204 });
  });
  ctx.on('weberror', e => v.erros.push(e.error().message));
  ctx.on('console', m => { if (/Content Security Policy/.test(m.text())) v.erros.push(m.text()); });
  await ctx.addInitScript(() => addEventListener('click', e => { if (e.target.closest?.('a[href^="tel:"]')) e.preventDefault(); }));
  v.page = await ctx.newPage();
  if (fonte) await (await ctx.newCDPSession(v.page)).send('Page.setFontSizes', { fontSizes: { standard: fonte, fixed: fonte } });
  v.abrir = async (p, q = '') => { await v.page.goto(`https://${host}${rota(p)}${q}`); if (js) await v.page.evaluate(async () => { await document.fonts.ready; await new Promise(r => setTimeout(r)); }); };
  v.zap = async () => { const [aba] = await Promise.all([ctx.waitForEvent('page'), v.page.locator('#contato-direto a[href*="wa.me"]').click()]); await aba.waitForLoadState(); await aba.close(); await v.page.waitForSelector('#aviso-wa.visivel'); };
  v.tel = async () => { await v.page.locator('#contato-direto a[href^="tel:"]').click(); };
  v.sossega = () => v.page.waitForTimeout(80);
  v.cookies = async () => (await ctx.cookies()).map(c => c.name).sort();
  v.google = () => v.externas.filter(e => e.caminho === '/pagead/conversion');
  v.meta = () => v.externas.filter(e => e.caminho === '/tr').map(e => [e.q.ev, e.q.canal].filter(Boolean).join(' '));
  v.sdk = n => v.externas.filter(e => e.caminho === (n === 'google' ? '/gtag/js' : '/pt_BR/fbevents.js')).length;
  v.painel = v.page.locator('#consentimento');
  v.guardada = () => v.page.evaluate(k => JSON.parse(localStorage.getItem(k)), CHAVE);
  v.avisoExpirada = () => v.page.locator('#consentimento-expirada').textContent();
  v.avancar = dias => ctx.clock.setSystemTime(Date.now() + dias * 864e5); // muda a data sem disparar os prazos da página
  v.passar = async dias => { for (; dias > 0; dias -= 20) await ctx.clock.fastForward(Math.min(dias, 20) * 864e5); }; // dispara os prazos; em etapas, pelo limite de 24 dias dos temporizadores
  v.escolher = async alvo => {
    if (['aceitar', 'recusar'].includes(alvo)) return v.page.click('#consentimento-' + alvo);
    await v.page.check('#consentimento-' + alvo); await v.page.click('#consentimento-salvar');
  };
  return v;
}
/** Roda, fecha e exige zero exceção e zero bloqueio de CSP */
async function com(cenario, opcoes, fn) {
  const v = await visitante(cenario, opcoes);
  try { await fn(v); assert.deepEqual(v.erros, []); } finally { await v.ctx.close(); }
}

let ambos, soGoogle, soMeta;
before(async () => {
  ambos = montar('ambos', { ativo: true, google: GOOGLE, meta: META });
  soGoogle = montar('google', { ativo: true, google: GOOGLE });
  soMeta = montar('meta', { ativo: true, meta: META });
  for (const s of [ambos, soGoogle, soMeta]) assert.ok(s.verificacao.ok, s.verificacao.saida);
  navegador = await chromium.launch();
});
after(async () => { await navegador?.close(); for (const d of copias) fs.rmSync(d, { recursive: true, force: true }); });

describe('anúncios', { concurrency: 4 }, () => {
/* ---------- Configuração ---------- */
test('site entregue: anúncios desligados, IDs vazios e nenhum código de publicidade', () => {
  const { ads } = JSON.parse(fs.readFileSync(path.join(RAIZ, 'site.config.json'), 'utf8'));
  assert.deepEqual(ads, { ativo: false, host: HOST, ...VAZIO, versaoPreferencias: 1 });
  const dist = path.join(RAIZ, 'dist');
  assert.ok(!fs.readdirSync(path.join(dist, 'assets')).some(f => f.startsWith('medicao')));
  for (const p of PAGINAS) assert.doesNotMatch(fs.readFileSync(path.join(dist, p + '.html'), 'utf8'), /id="consentimento|medicao-config|gtag|fbevents/);
  assert.doesNotMatch(semMapa(fs.readFileSync(path.join(dist, '_headers'), 'utf8')), /google|facebook/);
});
test('CAMPANHAS.md: 11 destinos com o H1 e as âncoras que estão no site', () => {
  const linhas = fs.readFileSync(path.join(RAIZ, 'CAMPANHAS.md'), 'utf8').split('\n').filter(l => l.startsWith('| ' + SITE + '/')).map(l => l.split('|').map(c => c.trim()));
  assert.deepEqual(linhas.map(l => l[1].replace(SITE + '/', '') || 'index').sort(), [...DESTINOS].sort());
  for (const l of linhas) {
    const h = fs.readFileSync(path.join(RAIZ, 'dist', (l[1].replace(SITE + '/', '') || 'index') + '.html'), 'utf8');
    assert.equal(h.match(/<h1[^>]*>([^<]*)</)[1].replaceAll('&nbsp;', ' '), l[3]);
    for (const a of l[5].match(/#[\w-]+/g)) assert.ok(h.includes(`id="${a.slice(1)}"`) && h.includes(`href="${a}"`), a);
  }
});
test('desligado com IDs preenchidos: nada entra', () => {
  const s = montar('desligado', { ativo: false, google: GOOGLE, meta: META }, { aprovada: false });
  assert.ok(s.verificacao.ok, s.verificacao.saida);
  assert.doesNotMatch(lerPag(s, 'index'), /id="consentimento|AW-0/);
});
test('política em minuta bloqueia a ativação', () => {
  const s = montar('minuta', { ativo: true, google: GOOGLE }, { aprovada: false });
  assert.equal(s.build.ok, false); assert.match(s.build.saida, /aviso de privacidade ainda é minuta/);
});
for (const [nome, ads, aviso, google, meta] of [
  ['ID do Google inválido desliga só o Google', { google: { ...GOOGLE, id: 'G-' + 'A'.repeat(10) }, meta: META }, /Google desligado: id inválido/, false, true],
  ['ID do Google ausente com rótulos', { google: { ...GOOGLE, id: '' }, meta: META }, /Google desligado: id ausente/, false, true],
  ['Pixel inválido desliga só a Meta', { google: GOOGLE, meta: { pixelId: 'abc' } }, /Meta desligada/, true, false],
  ['rótulo ausente desliga só o canal', { google: { ...GOOGLE, rotuloTelefone: '' } }, /rótulo de telefone ausente/, true, false],
  ['rótulos iguais', { google: { ...GOOGLE, rotuloTelefone: GOOGLE.rotuloWhatsApp } }, /rótulos diferentes/, false, false],
  ['host errado', { google: GOOGLE, host: 'justiniano.adv.br' }, /ads\.host deve ser/, false, false],
  ['versão inválida', { google: GOOGLE, versaoPreferencias: '1' }, /versaoPreferencias/, false, false],
  ['ativo como texto', { google: GOOGLE, ativo: 'true' }, /true ou false/, false, false],
]) test('configuração: ' + nome, () => {
  const s = montar('config', { ativo: true, ...ads }), c = s.build.ok ? configDe(lerPag(s, 'index')) : null;
  assert.ok(s.verificacao.ok, s.verificacao.saida); assert.match(s.build.saida, aviso);
  assert.equal(!!c?.google, google); assert.equal(!!c?.meta, meta);
  if (nome.startsWith('rótulo ausente')) assert.equal(c.google.telefone, '');
});
test('CSP mínima: por página e por fornecedor', () => {
  const c = (s, p) => semMapa(cspDe(s.dist, rota(p)));
  for (const [s, ps] of [[ambos, ['404', 'privacidade']], [soMeta, PAGINAS.filter(p => p !== 'index')]]) for (const p of ps) assert.doesNotMatch(c(s, p), /https:/);
  assert.match(c(ambos, 'index'), /googletagmanager.*facebook/);
  assert.equal(c(ambos, 'inventario'), c(soGoogle, 'index')); assert.doesNotMatch(c(ambos, 'inventario'), /facebook/);
  assert.doesNotMatch(c(soMeta, 'index'), /google/);
  for (const s of [ambos, soGoogle, soMeta]) for (const p of PAGINAS) assert.doesNotMatch(c(s, p), /\*|script-src[^;]*unsafe|frame-src/);
});

test('verificador recusa a Meta liberada em página de tema', () => {
  const h = path.join(soMeta.dist, '_headers'), antes = fs.readFileSync(h, 'utf8'), regra = antes.slice(antes.indexOf(SITE + '/\n'));
  try { fs.writeFileSync(h, antes + '\n' + regra.replace(SITE + '/', SITE + '/inventario')); const r = rodar('verificar.mjs', soMeta.dir); assert.equal(r.ok, false); assert.match(r.saida, /não pode ter política própria/); } finally { fs.writeFileSync(h, antes); }
});

test('Wrangler real: uma só CSP por resposta e parâmetros mantidos no redirecionamento', async () => {
  const pedir = (caminho, porta = 8795) => new Promise((ok, erro) => http.get({ host: '127.0.0.1', port: porta, path: caminho }, r => { r.resume(); ok({ status: r.statusCode, h: r.headers, csp: r.rawHeaders.filter((x, i) => i % 2 && /^content-security-policy$/i.test(r.rawHeaders[i - 1])) }); }).on('error', erro));
  const w = spawn(process.execPath, [path.join(RAIZ, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), 'dev', '--local', '--port', '8795', '--host', HOST, '--inspector-port', '0', '--show-interactive-dev-session=false'], { cwd: ambos.dir, stdio: 'ignore', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  try {
    for (let i = 0; ; i++) { try { await pedir('/robots.txt'); break; } catch (e) { if (i > 100) throw e; await new Promise(r => setTimeout(r, 200)); } }
    for (const p of PAGINAS) assert.deepEqual((await pedir(rota(p))).csp, [cspDe(ambos.dist, rota(p))], p);
    const q = '?utm_source=google&utm_campaign=c01&gclid=T1&gbraid=T2&wbraid=T3&fbclid=T4';
    for (const c of ['/usucapiao.html', '/usucapiao/', '/index.html']) { const r = await pedir(c + q); assert.equal(r.status, 307); assert.ok(r.h.location.endsWith(q), r.h.location); }
  } finally { w.kill('SIGTERM'); }
});

/* ---------- As 13 páginas ---------- */
for (const p of PAGINAS) test(`rota ${p}`, () => com(ambos, {}, async v => {
  const destino = DESTINOS.includes(p);
  await v.abrir(p);
  assert.equal(await v.painel.isVisible(), destino);
  if (destino) { await v.zap(); await v.tel(); await v.sossega(); }   // cliques antes do aceite
  assert.deepEqual([v.externas.length, await v.cookies()], [0, []], 'nada antes do aceite');
  await v.page.click('#consentimento-rever');
  assert.ok(await v.painel.isVisible());
  await v.escolher('aceitar'); await v.sossega();
  if (!destino) {
    await v.page.reload(); await v.sossega();
    assert.deepEqual([v.externas.length, await v.cookies(), await v.painel.isVisible()], [0, [], false], 'excluída mesmo com aceite');
    return;
  }
  assert.equal(v.google().length, 0, 'cliques anteriores não são reenviados');
  await v.zap(); await v.tel(); await v.sossega();
  assert.deepEqual(v.google().map(e => e.q.send_to), [`${GOOGLE.id}/${GOOGLE.rotuloWhatsApp}`, `${GOOGLE.id}/${GOOGLE.rotuloTelefone}`]);
  assert.deepEqual(v.meta(), p === 'index' ? ['PageView', 'Contact whatsapp', 'Contact telefone'] : [], 'Meta só na inicial');
  assert.equal(v.sdk('meta'), p === 'index' ? 1 : 0);
  for (const e of v.google()) assert.deepEqual([e.q.url, e.q.ref, e.q.titulo, e.referer], [SITE + '/', SITE + '/', 'Site', SITE + '/']);
  if (p !== 'index') assert.doesNotMatch(JSON.stringify(v.externas), new RegExp(p), 'o tema não sai do site');
  assert.deepEqual(v.contatos.map(u => u.replace(/\/$/, '')), Array(2).fill(`https://wa.me/551148133970?text=${encodeURIComponent(JSON.parse(fs.readFileSync(path.join(RAIZ, 'site.config.json'), 'utf8')).mensagemWhatsApp)}`));
}));

/* ---------- Escolhas ---------- */
test('recusa: zero requisições e zero cookies, também na nova visita', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('recusar'); await v.zap(); await v.tel(); await v.sossega();
  await v.abrir('usucapiao'); await v.zap(); await v.sossega();
  assert.deepEqual([v.externas.length, await v.cookies(), await v.painel.isVisible()], [0, [], false]);
}));
for (const f of ['google', 'meta']) test(`${f} apenas, com os dois disponíveis`, () => com(ambos, {}, async v => {
  await v.abrir('index');
  for (const x of ['google', 'meta']) { assert.ok(await v.page.isVisible('#consentimento-' + x)); assert.equal(await v.page.isChecked('#consentimento-' + x), false, 'começa desmarcado'); }
  await v.escolher(f); await v.zap(); await v.tel(); await v.sossega();
  assert.deepEqual([v.sdk('google'), v.sdk('meta')], f === 'google' ? [1, 0] : [0, 1]);
  assert.deepEqual([v.google().length, v.meta().length], f === 'google' ? [2, 0] : [0, 3]);
  assert.deepEqual(await v.cookies(), [f === 'google' ? '_gcl_au' : '_fbp']);
}));
for (const [nome, s, f] of [['google', () => soGoogle, 'google'], ['meta', () => soMeta, 'meta']]) test(`só ${nome} configurado`, () => com(s(), {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.zap(); await v.sossega();
  assert.deepEqual([v.google().length, v.meta().length], f === 'google' ? [1, 0] : [0, 2]);
  assert.equal(await v.page.locator('#consentimento-' + (f === 'google' ? 'meta' : 'google')).count(), 0);
  await v.ctx.clearCookies(); await v.page.evaluate(() => localStorage.clear()); await v.abrir('inventario');
  assert.equal(await v.painel.isVisible(), f === 'google', 'só pergunta onde o fornecedor funciona');
}));
test('consentimento do Google: padrão negado antes de tudo, só medição liberada', () => com(soGoogle, {}, async v => {
  await v.abrir('usucapiao'); assert.equal(await v.page.evaluate(() => typeof window.dataLayer), 'undefined');
  await v.escolher('aceitar'); await v.sossega();
  const fila = await v.page.evaluate(() => window.dataLayer.map(a => JSON.parse(JSON.stringify([...a]))));
  const N = 'denied', S = 'granted';
  assert.deepEqual(fila[0], ['consent', 'default', { ad_storage: N, analytics_storage: N, ad_user_data: N, ad_personalization: N }]);
  assert.deepEqual(fila[1], ['consent', 'update', { ad_storage: S, ad_user_data: S }]);
  const config = fila.find(a => a[0] === 'config');
  assert.deepEqual([config[2].allow_enhanced_conversions, config[2].allow_ad_personalization_signals, config[2].send_page_view], [false, false, false]);
}));
test('Meta: sem eventos automáticos nem correspondência avançada', () => com(soMeta, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  assert.deepEqual(await v.page.evaluate(() => [window.__auto, window.__avancada]), [undefined, undefined]);
}));
test('nova visita com aceite: não pergunta de novo e mede uma vez', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega(); v.externas.length = 0;
  await v.page.reload(); await v.sossega();
  assert.equal(await v.painel.isVisible(), false); assert.deepEqual(v.meta(), ['PageView']); assert.equal(v.sdk('google'), 1);
}));
test('revogação: para, apaga cookies, recarrega e mantém a escolha', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  assert.deepEqual(await v.cookies(), ['_fbp', '_gcl_au']); v.externas.length = 0;
  await v.page.click('#consentimento-rever');
  await Promise.all([v.page.waitForEvent('load'), v.page.click('#consentimento-recusar')]);
  await v.zap(); await v.tel(); await v.sossega();
  assert.deepEqual([v.externas.length, await v.cookies(), await v.painel.isVisible()], [0, [], false]);
  const g = JSON.parse(await v.page.evaluate(() => localStorage.getItem('justiniano:preferencias')));
  assert.deepEqual(Object.keys(g).sort(), ['google', 'meta', 'validade', 'versao']); assert.deepEqual([g.google, g.meta], [false, false]);
}));
test('revogação com rascunho aberto: para na hora e não apaga o texto', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  await v.page.click('details:has(#rascunho) > summary'); await v.page.fill('#rascunho', 'texto sintético'); v.externas.length = 0;
  await v.page.click('#consentimento-rever'); await v.page.click('#consentimento-recusar');
  assert.ok(await v.page.isVisible('#consentimento-recarregar')); assert.equal(await v.page.inputValue('#rascunho'), 'texto sintético');
  await v.page.locator('#contato-direto a[href^="tel:"]').click(); await v.sossega();
  assert.equal(v.externas.length, 0);
}));
test('política de privacidade permite retirar a autorização', () => com({ ...ambos }, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega(); v.externas.length = 0;
  await v.abrir('privacidade'); await v.page.click('#consentimento-rever'); await v.page.click('#consentimento-recusar'); await v.sossega();
  assert.deepEqual([v.externas.length, await v.cookies()], [0, []]);
}));
for (const [nome, valor] of [['vencida', { versao: 1, google: true, meta: true, validade: 1 }], ['de outra versão', { versao: 0, google: true, meta: true, validade: Date.now() + 1e9 }], ['com validade longa demais', { versao: 1, google: true, meta: true, validade: Date.now() + 1e12 }], ['corrompida', '{']])
  test(`escolha ${nome}: bloqueia e pergunta de novo`, () => com(ambos, {}, async v => {
    await v.ctx.addInitScript(x => localStorage.setItem('justiniano:preferencias', x), typeof valor === 'string' ? valor : JSON.stringify(valor));
    await v.abrir('index'); await v.sossega();
    assert.deepEqual([v.externas.length, await v.painel.isVisible()], [0, true]);
  }));
test('armazenamento bloqueado: pergunta e só vale na página aberta', () => com(ambos, {}, async v => {
  await v.ctx.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('simulado', 'SecurityError'); } }));
  await v.abrir('index'); await v.sossega(); assert.equal(v.externas.length, 0);
  await v.escolher('aceitar'); await v.zap(); await v.sossega(); assert.equal(v.google().length, 1);
}));

/* ---------- Atribuição e dados ---------- */
test('parâmetros: só o identificador do clique segue ao Google; links do site ficam limpos', () => com(ambos, {}, async v => {
  await v.abrir('usucapiao', '?utm_source=google&utm_medium=cpc&utm_campaign=c01&utm_content=a01&gclid=' + CLIQUE + '&nome=Fulana');
  assert.equal(await v.page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length), 0);
  await v.escolher('aceitar'); await v.zap(); await v.sossega();
  assert.equal(v.google()[0].q.url, SITE + '/?gclid=' + CLIQUE);
  assert.doesNotMatch(JSON.stringify(v.externas), /Fulana|usucapiao|utm_/); assert.equal(v.sdk('meta'), 0, 'parâmetro estranho bloqueia o Pixel');
  assert.equal(await v.page.locator('a[href*="gclid"], a[href*="utm_"]').count(), 0);
}));
for (const [q, esperado] of [['?utm_source=meta&utm_medium=paid_social&utm_campaign=c01&utm_content=a01&fbclid=' + CLIQUE, 1], ['#contato', 1], ['?utm_campaign=inventario', 0], ['?nome=Fulana', 0], ['?fbclid=T', 0], ['?fbclid=joao%40exemplo.com', 0], ['?fbclid=' + CLIQUE.repeat(20), 0], [`?fbclid=${CLIQUE}&fbclid=${CLIQUE}`, 0], ['#nome=Fulana', 0]])
  test(`Pixel na inicial com ${q.slice(0, 70)}: ${esperado ? 'permitido' : 'bloqueado'}`, () => com(soMeta, {}, async v => {
    await v.abrir('index', q); await v.escolher('aceitar'); await v.sossega(); assert.equal(v.sdk('meta'), esperado);
  }));
for (const [q, vai] of [[CLIQUE, true], ['curto1', false], ['Fulana de Tal 11999990000', false], ['semnumeronenhumaqui', false], ['a1'.repeat(200), false]])
  test(`gclid "${q.slice(0, 30)}": ${vai ? 'segue' : 'não segue'} ao Google`, () => com(soGoogle, {}, async v => {
    await v.abrir('index', '?gclid=' + encodeURIComponent(q)); await v.escolher('aceitar'); await v.tel(); await v.sossega();
    assert.equal(v.google()[0].q.url, SITE + '/' + (vai ? '?gclid=' + q : ''));
  }));
test('Pixel e página anterior: só mede se ela não revelar o assunto', () => com(soMeta, {}, async v => {
  const irAInicial = async () => { await v.sossega(); v.externas.length = 0; await v.page.locator('footer a[href="/"], header a[href="/"]').first().click(); await v.page.waitForURL(SITE + '/'); await v.sossega(); return v.meta(); };
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  await v.abrir('privacidade'); assert.deepEqual(await irAInicial(), ['PageView']);
  assert.equal(v.externas.find(e => e.caminho === '/tr').q.dl, SITE + '/');
  for (const [p, q] of [['inventario', ''], ['privacidade', '?nome=Fulana']]) { await v.abrir(p, q); assert.deepEqual(await irAInicial(), [], p + q); assert.equal(v.externas.length, 0); }
}));

/* ---------- Validade, revogação e abas ---------- */
const TEXTO_EXPIRADA = 'Sua escolha de privacidade expirou. Você pode escolher novamente. O atendimento continua disponível.';
/** Situação esperada depois de vencer: nada sai, nada fica guardado e a pergunta volta, com o contato funcionando */
async function conferirVencida(v) {
  await v.page.waitForSelector('#consentimento:not([hidden])');
  assert.equal(await v.avisoExpirada(), TEXTO_EXPIRADA);
  assert.deepEqual([await v.cookies(), await v.guardada().catch(() => null)], [[], null]);
  v.externas.length = 0; await v.zap(); await v.page.click('#aviso-wa-fechar'); await v.tel(); await v.sossega();
  assert.equal(v.externas.length, 0, 'zero envios depois de vencer'); assert.ok(v.contatos.length > 0);
}
test('vence na mesma aba, sem recarregar: 180 dias em etapas, rascunho intacto e nenhum evento repetido', () => com(ambos, { relogio: true }, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  await v.page.click('details:has(#rascunho) > summary'); await v.page.fill('#rascunho', 'texto sintético');
  const { validade } = await v.guardada();
  for (const dias of [100, 79]) { await v.passar(dias); await v.sossega(); assert.equal(await v.painel.isVisible(), false, 'ainda vale'); }
  await v.tel(); await v.sossega(); assert.deepEqual([v.google().length, v.meta().length], [1, 2]);
  assert.equal((await v.guardada()).validade, validade, 'a data não é renovada na leitura');
  await v.passar(1.1);
  await conferirVencida(v);
  assert.equal(await v.page.inputValue('#rascunho'), 'texto sintético');
  await v.escolher('aceitar'); await v.sossega();
  assert.equal(v.externas.length, 0, 'novo aceite não repete visita nem cliques'); assert.equal(await v.avisoExpirada(), '');
  await v.page.waitForTimeout(1050); await v.tel(); await v.sossega(); assert.deepEqual([v.google().length, v.meta()], [1, ['Contact telefone']]);
}));
test('vencida no instante do clique: o evento é descartado', () => com(ambos, { relogio: true }, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega(); v.externas.length = 0;
  await v.avancar(181); await v.tel(); await v.sossega();
  assert.equal(v.externas.length, 0); await conferirVencida(v);
}));
for (const evento of ['visibilitychange', 'pageshow', 'storage']) test(`vencida ao voltar, por ${evento}`, () => com(ambos, { relogio: true }, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega(); await v.avancar(181);
  await v.page.evaluate(([n, k]) => (n === 'visibilitychange' ? document : window).dispatchEvent(n === 'storage' ? new StorageEvent(n, { key: k }) : new Event(n)), [evento, CHAVE]);
  await conferirVencida(v);
}));
test('vencida na página de privacidade: limpa e não pergunta ali', () => com(ambos, { relogio: true }, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega(); await v.abrir('privacidade');
  await v.passar(181); await v.sossega();
  assert.deepEqual([await v.guardada(), await v.painel.isVisible(), await v.cookies()], [null, false, []]);
}));
test('armazenamento bloqueado: a escolha em memória também vence', () => com(ambos, { relogio: true }, async v => {
  await v.ctx.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('simulado', 'SecurityError'); } }));
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  await v.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await v.tel(); await v.sossega();
  assert.equal(v.google().length, 1, 'continua valendo ao voltar à aba');
  await v.page.waitForTimeout(1050); // antes disso, seria toque duplo
  await v.avancar(181); await v.tel(); await conferirVencida(v);
}));
test('gravação recusada: a escolha nova vale na página e a antiga não volta', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  await v.page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('simulado', 'QuotaExceededError'); }; });
  await v.page.click('details:has(#rascunho) > summary'); await v.page.fill('#rascunho', 'texto sintético'); v.externas.length = 0;
  await v.page.click('#consentimento-rever'); await v.page.click('#consentimento-recusar'); await v.tel(); await v.sossega();
  assert.deepEqual([v.externas.length, await v.guardada()], [0, null]);
}));
test('outra aba: revogar para esta na hora, e uma escolha renovada é adotada', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  await v.page.click('details:has(#rascunho) > summary'); await v.page.fill('#rascunho', 'texto sintético');
  const outra = await v.ctx.newPage(); await outra.goto(SITE + '/usucapiao'); await outra.waitForTimeout(100); v.externas.length = 0;
  await outra.evaluate(k => { const p = JSON.parse(localStorage.getItem(k)); p.validade -= 1000; p.meta = false; localStorage.setItem(k, JSON.stringify(p)); }, CHAVE);
  await v.page.waitForSelector('#consentimento-recarregar:not([hidden])');
  await v.tel(); await v.sossega(); assert.deepEqual([v.google().length, v.meta()], [1, []], 'só o fornecedor retirado para');
  v.externas.length = 0;
  await outra.click('#consentimento-rever'); await Promise.all([outra.waitForEvent('load'), outra.click('#consentimento-recusar')]);
  await v.sossega(); await v.page.waitForTimeout(1050); await v.tel(); await v.sossega();
  assert.deepEqual([v.externas.length, await v.page.inputValue('#rascunho'), await v.cookies()], [0, 'texto sintético', []]);
}));
test('retirada: texto exato, e o valor inicial do rascunho não conta como edição', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega();
  const padrao = () => v.page.evaluate(() => { const r = document.getElementById('rascunho'); r.defaultValue = 'Olá, texto padrão'; });
  await padrao(); await v.page.click('#consentimento-rever');
  await Promise.all([v.page.waitForEvent('load'), v.page.click('#consentimento-recusar')]);
  await v.page.click('#consentimento-rever'); await v.escolher('aceitar'); await v.sossega();
  await padrao(); await v.page.click('details:has(#rascunho) > summary'); await v.page.fill('#rascunho', ''); // apagar o padrão é edição
  await v.page.click('#consentimento-rever'); await v.page.click('#consentimento-recusar');
  assert.equal(await v.page.locator('#consentimento-recarregar p').textContent(), 'Autorização retirada. O site interrompeu o envio de novos eventos. Para remover o código já carregado, recarregue a página. Copie antes qualquer alteração que queira guardar.');
}));
test('código lento: o que estava na fila não sai depois da retirada', () => com(ambos, { segurar: true }, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.tel(); await v.sossega();
  await v.page.click('details:has(#rascunho) > summary'); await v.page.fill('#rascunho', 'texto sintético');
  await v.page.click('#consentimento-rever'); await v.page.click('#consentimento-recusar');
  v.soltar(); await v.page.waitForFunction(() => window.google_tag_manager && window.fbq.callMethod); await v.sossega();
  assert.deepEqual([v.google().length, v.meta(), await v.cookies()], [0, [], []]);
}));
test('mapa: rolar não pede nada; o clique cria um quadro, sem evento nem autorização de publicidade', () => com(ambos, {}, async v => {
  const usar = async () => {
    await v.page.locator('[data-mapa]').scrollIntoViewIfNeeded(); await v.sossega(); assert.deepEqual([v.mapas.length, await v.page.locator('iframe').count()], [0, 0]);
    await v.page.locator('[data-mapa] button').evaluate(b => { b.click(); b.click(); }); await v.page.waitForTimeout(200);
    assert.deepEqual([v.mapas, await v.page.locator('iframe').count(), v.externas.length], [[MAPA], 1, 0]);
  };
  await v.abrir('index'); await usar();
  assert.deepEqual([await v.guardada(), await v.painel.isVisible(), await v.cookies()], [null, true, []]);
  await v.escolher('aceitar'); await v.sossega(); await v.abrir('index'); await v.sossega(); v.externas.length = v.mapas.length = 0; await usar();
}));
test('ações que não contam: ir ao contato, menu, copiar e campos', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega(); v.externas.length = 0;
  await v.page.locator('.barra a[href="#contato-direto"]').click(); await v.page.click('#menu-botao'); await v.page.keyboard.press('Escape');
  await v.page.click('details:has(#rascunho) > summary'); await v.page.fill('#rascunho', 'CPF sintético 000'); await v.page.click('#copiar'); await v.sossega();
  assert.equal(v.externas.length, 0);
}));
test('toque duplo e teclado contam uma vez', () => com(ambos, {}, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.sossega(); v.externas.length = 0;
  await v.page.locator('#contato-direto a[href^="tel:"]').dblclick(); await v.sossega(); assert.deepEqual([v.google().length, v.meta().length], [1, 1]);
  await v.page.waitForTimeout(1050); await v.page.locator('#contato-direto a[href^="tel:"]').press('Enter'); await v.sossega(); assert.deepEqual([v.google().length, v.meta().length], [2, 2]);
}));

/* ---------- Hosts, bloqueadores, sem JavaScript ---------- */
for (const host of ['previa-site-justiniano-adv.exemplo.workers.dev', 'justiniano.adv.br', 'localhost']) test(`host alternativo ${host}: nem pergunta nem tags`, () => com(ambos, { host }, async v => {
  // Só a página principal do host testado: em um quadro de outra origem, a preferência iria para o lugar errado ou lançaria SecurityError
  await v.ctx.addInitScript(esperado => {
    if (window !== window.top || location.origin !== 'https://' + esperado) return;
    localStorage.setItem('justiniano:preferencias', JSON.stringify({ versao: 1, google: true, meta: true, validade: Date.now() + 1e9 }));
  }, host);
  await v.abrir('index'); await v.zap(); await v.tel(); await v.sossega();
  assert.deepEqual([v.externas.length, await v.painel.isVisible()], [0, false]);
  const { origins } = await v.ctx.storageState();
  assert.deepEqual(origins.map(o => [o.origin, o.localStorage.map(x => x.name)]), [['https://' + host, ['justiniano:preferencias']]], 'escolha gravada só na origem testada');
}));
test('com bloqueador: contato e escolha continuam funcionando', () => com(ambos, { bloqueador: true }, async v => {
  await v.abrir('index'); await v.escolher('aceitar'); await v.zap(); await v.tel(); await v.sossega();
  assert.equal(v.contatos.length, 1); assert.deepEqual([v.google().length, v.meta().length], [0, 0]);
}));
test('sem JavaScript: 11 páginas com contato, sem painel e sem requisições', () => com(ambos, { js: false }, async v => {
  for (const p of DESTINOS) {
    await v.abrir(p);
    assert.equal(await v.painel.isVisible(), false); assert.equal(await v.page.locator('#consentimento-rever').isVisible(), false);
    for (const h of ['wa.me', 'tel:']) assert.ok(await v.page.locator(`#contato-direto a[href*="${h}"]`).isVisible(), p);
  }
  assert.equal(v.externas.length, 0);
}));

/* ---------- Painel nas quatro larguras ---------- */
for (const [largura, altura, fonte] of [[320, 568], [390, 800], [768, 1024], [1440, 900], [390, 800, 32], [320, 568, 32], [844, 390], [1280, 256]]) test(`painel em ${largura}x${altura}${fonte ? ' com fonte de 32 px' : ''}`, () => com(ambos, { viewport: { width: largura, height: altura }, fonte }, async v => {
  await v.abrir('inventario');
  const m = await v.page.evaluate(() => {
    const c = i => document.getElementById(i).getBoundingClientRect(), p = c('consentimento'), b = document.querySelector('.barra').getBoundingClientRect(), t = document.getElementById('topo').getBoundingClientRect();
    return { fixo: getComputedStyle(document.getElementById('consentimento')).position === 'fixed', transborda: document.documentElement.scrollWidth - document.documentElement.clientWidth, cobreBarra: b.height > 0 && getComputedStyle(document.querySelector('.barra').closest('.rodape-fixo')).position !== 'static' && p.bottom > b.top + 1 && p.top < b.bottom, cobreTopo: p.top < t.bottom - 1 && p.bottom > t.top + 1,
      botoes: ['aceitar', 'recusar', 'salvar'].map(x => c('consentimento-' + x)).map(r => [Math.round(r.width), Math.round(r.height)]) };
  });
  assert.ok(m.transborda <= 0, 'rolagem lateral'); if (m.fixo) assert.equal(m.cobreBarra, false, 'cobre a barra'); // em telas muito baixas ele é parte da página, e a barra passa por cima ao rolar assert.equal(m.cobreTopo, false, 'cobre o cabeçalho');
  for (const [w, h] of m.botoes) { assert.equal(w, m.botoes[0][0], 'mesma largura'); assert.ok(h >= 44); }
  // Percurso por teclado: nenhum foco fica escondido atrás do painel ou da barra
  const escondidos = await v.page.evaluate(async () => {
    const lista = [], painel = document.getElementById('consentimento'), fixo = document.querySelector('.barra');
    for (const e of document.querySelectorAll('#consentimento a, #consentimento button, main a[href], main button, main summary, footer a[href], footer button')) {
      if (!e.offsetParent && !painel.contains(e) || e.closest('.rodape-fixo')) continue;
      e.focus(); if (document.activeElement !== e) continue; // recolhido
      await new Promise(r => requestAnimationFrame(r));
      const r = e.getBoundingClientRect(), topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (topo && !e.contains(topo) && (painel.contains(topo) || fixo.contains(topo))) lista.push(e.textContent.trim().slice(0, 40));
    }
    return lista;
  });
  assert.deepEqual(escondidos, [], 'foco encoberto');
}));
test('painel: textos aprovados, recusa com o mesmo destaque e opções só do que está configurado', async () => {
  for (const [s, nomes] of [[ambos, ['Google Ads', 'Meta']], [soGoogle, ['Google Ads']], [soMeta, ['Meta']]]) await com(s, {}, async v => {
    await v.abrir('index');
    const p = await v.painel.evaluate(e => ({ titulo: e.querySelector('#consentimento-titulo').textContent, texto: e.querySelector('#consentimento-texto').textContent, opcoes: [...e.querySelectorAll('label strong')].map(x => x.textContent.replace('.', '')),
      botoes: [...e.querySelectorAll('.consentimento-acoes button')].map(b => [b.textContent, b.className, getComputedStyle(b).backgroundColor]), marcadas: e.querySelectorAll('input:checked').length }));
    assert.equal(p.titulo, 'Preferências de privacidade');
    assert.ok(p.texto.startsWith('Com sua autorização, podemos medir cliques nos botões de contato para avaliar campanhas. Você pode recusar e continuar usando o site.'));
    assert.deepEqual(p.opcoes, nomes); assert.equal(p.marcadas, 0);
    assert.deepEqual(p.botoes.map(b => b[0]), ['Recusar opcionais', 'Salvar preferências', 'Aceitar opcionais']);
    assert.equal(new Set(p.botoes.map(b => b[1] + b[2])).size, 1, 'mesmo destaque');
    await v.page.click('#consentimento-salvar'); await v.zap(); await v.sossega();   // salvar sem marcar nada equivale a recusar
    assert.deepEqual([v.externas.length, await v.cookies()], [0, []]);
  });
});
test('painel: teclado, Esc e axe', () => com(ambos, {}, async v => {
  await v.abrir('index');
  const ordem = []; for (let i = 0; i < 8; i++) { await v.page.keyboard.press('Tab'); ordem.push(await v.page.evaluate(() => document.activeElement.id)); }
  assert.ok(['recusar', 'salvar', 'aceitar', 'google', 'meta'].every(x => ordem.includes('consentimento-' + x)), 'alcançado logo no início: ' + ordem);
  const ax = await new AxeBuilder({ page: v.page }).analyze();
  assert.deepEqual(ax.violations.map(x => x.id), []);
  await v.page.focus('#consentimento-google'); await v.page.keyboard.press('Space'); await v.page.focus('#consentimento-salvar'); await v.page.keyboard.press('Enter');
  assert.equal(await v.painel.isVisible(), false); await v.sossega(); assert.deepEqual([v.sdk('google'), v.sdk('meta')], [1, 0]);
  await v.page.focus('#consentimento-rever'); await v.page.keyboard.press('Enter');
  assert.equal(await v.page.evaluate(() => document.activeElement.id), 'consentimento-titulo'); assert.ok(await v.page.isChecked('#consentimento-google'), 'mostra a escolha atual');
  await v.page.keyboard.press('Escape'); assert.equal(await v.page.evaluate(() => document.activeElement.id), 'consentimento-rever');
}));
});
