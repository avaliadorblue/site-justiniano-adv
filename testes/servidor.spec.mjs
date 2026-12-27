// Rotas, redirecionamentos, 404, sitemap, robots e recursos, como o Wrangler os entrega
import { test, expect, PAGINAS, DOMINIO, INEXISTENTE } from './apoio/base.mjs';

const local = u => u.replace(DOMINIO, '');
const semSeguir = { maxRedirects: 0 };

test('todas as rotas, links, âncoras, srcset e símbolos respondem', async ({ request, page }) => {
  const vistos = new Map(), ids = new Map(), problemas = [];
  const abrir = async u => {
    if (!vistos.has(u)) vistos.set(u, await request.get(u, semSeguir).then(async r => ({ status: r.status(), tipo: r.headers()['content-type'] ?? '', corpo: /html|svg|css/.test(r.headers()['content-type'] ?? '') ? await r.text() : '' })));
    return vistos.get(u);
  };
  const idsDe = async u => {
    if (!ids.has(u)) ids.set(u, new Set([...(await abrir(u)).corpo.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])));
    return ids.get(u);
  };
  let conferidos = 0;
  for (const p of PAGINAS) {
    const r = await abrir(p.rota);
    if (r.status !== (p.tipo === 'erro' ? 404 : 200)) problemas.push(`${p.rota} respondeu ${r.status}`);
    // O DOM do próprio navegador interpreta os atributos, inclusive o que o verificador lê por expressão regular
    const alvos = await page.evaluate(h => {
      const d = new DOMParser().parseFromString(h, 'text/html'), lista = [];
      for (const e of d.querySelectorAll('[href],[src]')) lista.push(e.getAttribute('href') ?? e.getAttribute('src'));
      for (const e of d.querySelectorAll('[srcset],[imagesrcset]')) lista.push(...(e.getAttribute('srcset') ?? e.getAttribute('imagesrcset')).split(',').map(c => c.trim().split(/\s+/)[0]));
      for (const e of d.querySelectorAll('meta[content^="http"]')) lista.push(e.content);
      for (const e of d.querySelectorAll('script[type="application/ld+json"]')) JSON.stringify(JSON.parse(e.textContent), (k, v) => { if (k !== '@id' && typeof v === 'string' && /^https?:/.test(v)) lista.push(v); return v; });
      for (const m of [...d.querySelectorAll('style')].map(s => s.textContent).join('').matchAll(/url\(["']?([^"')]+)/g)) lista.push(m[1]);
      return lista;
    }, r.corpo);
    for (const bruto of new Set(alvos)) {
      if (/^(tel:|data:)/.test(bruto)) continue;
      const u = local(bruto);
      if (/^https?:/.test(u)) continue; // serviço externo: nunca é acessado
      conferidos++;
      const [cam, anc] = u.split('#'), destino = cam || p.rota, d = await abrir(destino);
      if (d.status !== 200 && destino !== INEXISTENTE) problemas.push(`${p.nome}: ${bruto} respondeu ${d.status}`); // redirecionamento interno também reprova
      if (anc && !(await idsDe(destino)).has(anc)) problemas.push(`${p.nome}: âncora ${bruto}`);
    }
  }
  expect(problemas).toEqual([]);
  expect(conferidos).toBeGreaterThan(300);
});

test('canonical, og:url, sitemap e robots', async ({ request }) => {
  const mapa = [...(await (await request.get('/sitemap.xml')).text()).matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]), indexaveis = [];
  for (const p of PAGINAS) {
    const h = await (await request.get(p.rota)).text(), um = re => [...h.matchAll(re)].map(m => m[1]);
    const noindex = /<meta name="robots" content="[^"]*noindex/.test(h), canonical = um(/<link rel="canonical" href="([^"]*)"/g);
    if (p.tipo === 'erro') { expect(noindex && !canonical.length).toBe(true); continue; }
    expect(canonical).toEqual([DOMINIO + p.rota]);
    expect(um(/<meta property="og:url" content="([^"]*)"/g)).toEqual(canonical);
    expect(noindex, p.nome).toBe(p.tipo === 'institucional' && p.situacao !== 'aprovada');
    if (!noindex) indexaveis.push(canonical[0]);
  }
  expect(mapa.sort()).toEqual(indexaveis.sort());
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain(`Sitemap: ${DOMINIO}/sitemap.xml`);
  expect(robots).not.toMatch(/^Disallow:\s*\S/m);
});

test('variações de endereço levam a uma só rota', async ({ request }) => {
  for (const p of PAGINAS.filter(p => p.tipo !== 'erro')) {
    const variantes = p.rota === '/' ? ['/index', '/index.html'] : [p.rota + '.html', p.rota + '/'];
    for (const v of variantes) {
      const r = await request.get(v + '?origem=teste', semSeguir);
      expect([301, 307, 308], v).toContain(r.status());
      const destino = new URL(r.headers().location, 'http://localhost');
      expect(destino.pathname, v).toBe(p.rota);
      expect(destino.search, 'parâmetros mantidos').toBe('?origem=teste');
    }
  }
});

test('404: página própria, em qualquer nível, com recursos carregados', async ({ request, page }) => {
  for (const u of [INEXISTENTE, '/pasta/que/nao-existe', '/usucapiao/extra', '/assets/nao-existe.js', '/docs/testes.md', '/site.config.json']) {
    const r = await request.get(u);
    expect(r.status(), u).toBe(404);
    expect(await r.text()).toContain('Página não encontrada');
  }
  await page.goto(INEXISTENTE);
  expect(await page.evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth) && document.documentElement.classList.contains('js'))).toBe(true);
});

test.describe('segurança', () => {
test.use({ errosEsperados: { lista: [/Content Security Policy.*script/i, /Content Security Policy.*exemplo\.invalid|exemplo\.invalid.*Content Security Policy/i] } });
test('cabeçalhos, CSP e cache', async ({ request, page }) => {
  const r = await request.get('/');
  expect(r.headers()).toMatchObject({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'strict-origin-when-cross-origin' });
  const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src https://www.google.com; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'";
  for (const p of PAGINAS) expect((await request.get(p.rota)).headers()['content-security-policy'], p.rota).toBe(csp);
  await page.goto('/');
  // A política é aplicada de verdade: script embutido e conexão externa são barrados
  const barrados = await page.evaluate(async () => {
    const lista = []; document.addEventListener('securitypolicyviolation', e => lista.push(e.effectiveDirective));
    const s = document.createElement('script'); s.textContent = 'window.__embutido = 1'; document.head.append(s);
    await fetch('https://exemplo.invalid/').catch(() => {});
    await new Promise(r => setTimeout(r, 50));
    return { lista, rodou: window.__embutido };
  });
  expect(barrados).toEqual({ lista: ['script-src-elem', 'connect-src'], rodou: undefined });
  const js = await page.locator('script[src]').getAttribute('src');
  expect((await request.get(js)).headers()['cache-control']).toContain('immutable');
  expect(r.headers()['cache-control'] ?? '').not.toContain('immutable');
});
});

test('Worker só com arquivos: nenhuma rota de API', async ({ request }) => {
  for (const u of ['/api/tracking/meta-capi', '/api/newsletter/subscribe']) expect((await request.get(u)).status(), u).toBe(404);
  expect((await request.post('/api/tracking/meta-capi', { data: {} })).ok()).toBe(false);
});

test('fontes, logotipo SVG e imagens carregam com a CSP ativa', async ({ page }) => {
  const status = {};
  page.on('response', r => { status[r.url()] = r.status(); });
  await page.goto('/');
  const r = await page.evaluate(async () => { await document.fonts.ready; return { fontes: Object.fromEntries([...document.fonts].map(f => [f.family.replaceAll('"', ''), f.status])), logo: document.querySelector('header svg use').getBoundingClientRect().width }; });
  // A reserva é uma fonte do aparelho, que pode faltar: o estado dela não importa. As duas da marca precisam carregar, e não há outra
  expect(r.fontes).toEqual({ 'Cormorant Garamond': 'loaded', Montserrat: 'loaded', 'Montserrat Reserva': expect.any(String) });
  expect(r.logo).toBeGreaterThan(20);
  await page.evaluate(() => document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; }));
  const imagens = await page.locator('img').all();
  expect(imagens.length).toBeGreaterThan(0);
  for (const img of imagens) { // uma a uma: a falha diz qual imagem e que resposta ela teve
    const alvo = await img.evaluate(el => el.currentSrc || el.src);
    await img.evaluate(el => el.decode()).catch(e => { throw new Error(`${alvo} não decodificou (resposta ${status[alvo] ?? 'nenhuma'}): ${e.message}`, { cause: e }); });
    await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth > 0), { message: alvo }).toBe(true);
  }
});
