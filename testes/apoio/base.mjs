// Base de todos os testes no navegador: bloqueia a internet, registra erros e reprova o que não foi previsto
import fs from 'node:fs';
import path from 'node:path';
import { test as original, expect } from '@playwright/test';
import { RAIZ } from './copia.mjs';

const raiz = process.env.RAIZ_TESTADA || RAIZ;
export const CFG = JSON.parse(fs.readFileSync(path.join(raiz, 'site.config.json'), 'utf8'));
export const DOMINIO = CFG.dominio.replace(/\/+$/, '');
export const NUMERO = (process.env.WHATSAPP_NUMERO || CFG.whatsapp).replace(/\D/g, '');
export const TEL = 'tel:+55' + CFG.telefoneExibido.replace(/\D/g, '');
export const INEXISTENTE = '/rota-que-nao-existe';

/** Todas as páginas reais, lidas de src/paginas. "rota" é o endereço usado no teste. */
export const PAGINAS = fs.readdirSync(path.join(raiz, 'src', 'paginas')).filter(f => f.endsWith('.html')).map(f => {
  const fonte = fs.readFileSync(path.join(raiz, 'src', 'paginas', f), 'utf8'), nome = f.replace('.html', '');
  return {
    nome, ...JSON.parse(fonte.match(/^<!--pagina (.*)-->/)[1]),
    rota: { index: '/', 404: INEXISTENTE }[nome] ?? '/' + nome,
    tipo: { index: 'inicial', 404: 'erro', privacidade: 'institucional' }[nome] ?? 'tema',
  };
});
/** As 11 páginas com contato, mensagem sugerida e FAQ */
export const FLUXOS = PAGINAS.filter(p => p.tipo === 'inicial' || p.tipo === 'tema');

// Todo dado digitado nos testes é sintético e leva esta marca: se ela aparecer em qualquer requisição, o teste falha
export const MARCA = 'ZQX';
export const DADOS = { relato: `Relato fictício ${MARCA} & Filhos, com acento\nSegunda linha` };

const CONTATO = /^https:\/\/(wa\.me|www\.instagram\.com|share\.google|www\.google\.com\/maps)\//;
const legivel = t => { try { return decodeURIComponent(t); } catch { return t; } };

export const test = original.extend({
  /** Erros de console que o teste provoca de propósito. Cada um precisa acontecer; qualquer outro reprova. */
  errosEsperados: [{ lista: [] }, { option: true }],
  /** Resposta simulada para endereços externos: função(rota) => true se já respondeu */
  provedor: [null, { option: true }],

  vigia: [async ({ context, errosEsperados: { lista: previstos }, provedor }, use, info) => {
    const v = { externas: [], requisicoes: [], erros: [] };
    const local = u => /^(localhost|127\.0\.0\.1)$/.test(new URL(u).hostname);
    context.on('request', r => v.requisicoes.push({ url: r.url(), metodo: r.method(), corpo: r.postData() ?? '', cabecalhos: r.headers() }));
    // Vale para novas abas, navegação na mesma aba, imagens, scripts e envios em segundo plano
    await context.route(u => /^https?:$/.test(u.protocol) && !local(u.href), async rota => {
      const r = rota.request();
      v.externas.push({ url: r.url(), tipo: r.resourceType(), cabecalhos: r.headers() });
      if (provedor && await provedor(rota)) return;
      if (r.isNavigationRequest()) return rota.fulfill({ contentType: 'text/html', body: '<title>interceptado</title>' });
      return rota.abort('blockedbyclient');
    });
    await context.routeWebSocket(u => !local(u.href), ws => { v.externas.push({ url: ws.url(), tipo: 'websocket', cabecalhos: {} }); ws.close(); });
    // Eventos do site e toques no telefone, que não abre o discador. Escuta antes de qualquer script da página
    await context.addInitScript(() => {
      window.__eventos = []; window.__tel = [];
      const enviar = window.dispatchEvent;
      window.dispatchEvent = function (e) { if (/^site:/.test(e.type)) window.__eventos.push({ tipo: e.type, ...e.detail }); return enviar.call(this, e); };
      window.addEventListener('click', e => { const a = e.target.closest?.('a[href^="tel:"]'); if (a) { e.preventDefault(); window.__tel.push(a.getAttribute('href')); } });
    });
    context.on('weberror', e => v.erros.push('exceção: ' + e.error().message));
    context.on('console', m => {
      if (m.type() !== 'error') return;
      if (new URL(m.location().url || 'http://localhost/').pathname === INEXISTENTE && /status of 404/.test(m.text())) return; // o navegador anota o próprio 404
      v.erros.push(`console: ${m.text()} (${m.location().url})`);
    });
    context.on('requestfailed', r => { if (local(r.url()) && r.failure()?.errorText !== 'net::ERR_ABORTED') v.erros.push(`recurso: ${new URL(r.url()).pathname} ${r.failure()?.errorText}`); });

    await use(v);

    const sobra = v.erros.filter(e => !previstos.some(re => re.test(e)));
    if (v.erros.length) await info.attach('erros-do-navegador', { body: v.erros.join('\n'), contentType: 'text/plain' });
    expect.soft(sobra, 'exceções e erros de console inesperados').toEqual([]);
    for (const re of previstos) expect.soft(v.erros.some(e => re.test(e)), `o erro simulado ${re} deveria ter acontecido`).toBe(true);
    const vazou = v.requisicoes.filter(r => legivel(r.url + r.corpo + JSON.stringify(r.cabecalhos)).includes(MARCA));
    expect.soft(vazou.map(r => r.url), 'dado digitado saiu da página').toEqual([]);
    expect.soft(v.externas.filter(e => e.tipo !== 'document' || !CONTATO.test(e.url)).map(e => `${e.tipo} ${e.url}`), 'chamada externa não prevista').toEqual([]);
  }, { auto: true }],
});
export { expect };

export const URL_WHATSAPP = `https://wa.me/${NUMERO}`;

/** Toca no link, confere a nova aba interceptada e a fecha. Nada além do número pode sair. */
export async function abrirWhatsapp(page, link, opcoes) {
  const [aba] = await Promise.all([page.context().waitForEvent('page'), link.click(opcoes)]);
  await aba.waitForLoadState().catch(() => {});
  const url = aba.url() === 'about:blank' || aba.url().startsWith('chrome-error') ? await link.getAttribute('href') : aba.url();
  expect(url, 'só o número, sem consulta').toBe(URL_WHATSAPP);
  expect(await aba.evaluate(() => window.opener), 'a nova aba não controla o site').toBeNull();
  await aba.close();
}
/** Link direto, junto do aviso. A página de privacidade não tem: leva ao aviso da inicial. */
export const direto = page => page.locator('#contato-direto a[href*="wa.me"]');
export const eventos = page => page.evaluate(() => window.__eventos);
export const semTransbordo = page => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** A mensagem já vem escrita e visível, com os dois botões ligados por site.js */
export async function conferirMensagem(page) {
  await expect(page.locator('#rascunho')).toBeVisible();
  await expect(page.locator('#rascunho')).toHaveValue(CFG.mensagemWhatsApp);
  for (const b of ['#copiar', '#restaurar']) await expect(page.locator(b)).toBeVisible();
}
/** Troca a área de transferência por uma versão controlada: "nega", "ausente" ou "funciona" */
export const areaDeTransferencia = (page, modo) => page.addInitScript(modo => {
  let guardado = '';
  const valor = modo === 'ausente' ? undefined : {
    writeText: t => modo === 'nega' ? Promise.reject(new DOMException('negado', 'NotAllowedError')) : new Promise(r => setTimeout(() => { guardado = t; r(); }, 200)),
    readText: async () => guardado,
  };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: valor });
}, modo);
