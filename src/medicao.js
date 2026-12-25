/* Medição de anúncios. Só entra nas páginas com "ads.ativo" ligado e IDs válidos em site.config.json (CAMPANHAS.md).
   Independe de site.js: se falhar, os contatos continuam iguais. Não lê campos, textos nem o rascunho. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let cfg;
  try { cfg = JSON.parse($('medicao-config').textContent); } catch { return; }
  // Prévias, localhost e outros endereços: nem tags nem pergunta
  if (location.protocol !== 'https:' || location.hostname !== cfg.host) return;

  /* ---------- Escolha do visitante: por fornecedor, com versão e validade ---------- */
  const CHAVE = 'justiniano:preferencias', DIA = 864e5, FORNECEDORES = ['google', 'meta'].filter(f => cfg[f]);
  const NEGADO = { google: false, meta: false };
  function ler() {
    try {
      const p = JSON.parse(localStorage.getItem(CHAVE)), falta = p.validade - Date.now();
      return p.versao === cfg.versao && falta > 0 && falta <= cfg.dias * DIA ? { google: p.google === true, meta: p.meta === true } : null;
    } catch { return null; }
  }
  function gravar(e) {
    try { localStorage.setItem(CHAVE, JSON.stringify({ versao: cfg.versao, google: e.google, meta: e.meta, validade: Date.now() + cfg.dias * DIA })); } catch { /* vale só nesta página */ }
  }
  let escolha = ler();

  /* ---------- Endereço reduzido ----------
     O assunto da página não segue para o Google: só a raiz do site e, se houver, o identificador do clique no anúncio. */
  const busca = new URLSearchParams(location.search);
  const enderecoLimpo = () => {
    const u = new URL('/', location.origin);
    for (const k of ['gclid', 'gbraid', 'wbraid']) if (busca.get(k)) u.searchParams.set(k, busca.get(k));
    return u.href;
  };
  const origemExterna = () => { try { const o = new URL(document.referrer).origin; return o === location.origin ? '' : o + '/'; } catch { return ''; } };
  // O Pixel não aceita endereço reduzido: só roda onde nem a página, nem a visita anterior, nem os parâmetros revelam um assunto
  // Campanha e anúncio só com código neutro, como c01 e a01: um nome como "inventario" também revelaria o assunto
  const NEUTROS = { utm_source: /^(google|meta|facebook|instagram)$/, utm_medium: /^(cpc|paid|paid_social|social|organic)$/, utm_campaign: /^[a-z]\d{1,4}$/, utm_content: /^[a-z]\d{1,4}$/, gclid: /./, gbraid: /./, wbraid: /./, fbclid: /./ };
  const metaPermitida = () => {
    if (!cfg.meta.nestaRota || [...busca].some(([k, v]) => !Object.hasOwn(NEUTROS, k) || !NEUTROS[k].test(v))) return false;
    try { const r = new URL(document.referrer); return r.origin !== location.origin || r.pathname === '/'; } catch { return true; }
  };

  /* ---------- Fornecedores: nenhum código externo antes do aceite específico ---------- */
  const ligado = { google: false, meta: false };
  function carregar(url) { const s = document.createElement('script'); s.async = true; s.src = url; document.head.appendChild(s); }
  function gtag() { window.dataLayer.push(arguments); }   // o Google só reconhece o objeto "arguments"
  const ligar = {
    google() {
      window.dataLayer = window.dataLayer || [];
      gtag('consent', 'default', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted' });
      gtag('js', new Date());
      const neutro = { page_location: enderecoLimpo(), page_title: 'Site', page_referrer: origemExterna() };
      gtag('set', neutro);
      gtag('config', cfg.google.id, { ...neutro, send_page_view: false, allow_enhanced_conversions: false, allow_ad_personalization_signals: false });
      carregar('https://www.googletagmanager.com/gtag/js?id=' + cfg.google.id);
    },
    meta() {
      const f = function (...a) { if (f.callMethod) f.callMethod(...a); else f.queue.push(a); };
      f.push = f; f.loaded = true; f.version = '2.0'; f.queue = []; f.disablePushState = true;
      window.fbq = window._fbq = f;
      carregar('https://connect.facebook.net/pt_BR/fbevents.js');
      f('set', 'autoConfig', false, cfg.meta.pixelId);     // sem cliques, textos ou campos automáticos
      f('init', cfg.meta.pixelId);                         // sem correspondência avançada
      f('track', 'PageView');
    }
  };
  const permitido = {
    google: () => cfg.elegivel && !window.google_tag_manager,   // já existe outra tag na página: não conta em dobro
    meta: () => cfg.elegivel && !window.fbq && metaPermitida()
  };
  const desligar = {
    google() { gtag('consent', 'update', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }); },
    meta() { window.fbq('consent', 'revoke'); }
  };
  const COOKIES = { google: /^_gcl_|^_gac_/, meta: /^_fb[pc]$/ };
  function apagarCookies(e) {
    const partes = location.hostname.split('.');
    for (const c of document.cookie.split(';')) {
      const nome = c.split('=')[0].trim();
      if (!FORNECEDORES.some(f => !e[f] && COOKIES[f].test(nome))) continue;
      const fim = nome + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      document.cookie = fim;
      for (let i = 0; i < partes.length - 1; i++) document.cookie = fim + '; domain=.' + partes.slice(i).join('.');
    }
  }
  /** Aplica a escolha. Devolve true se retirou a autorização de algo já carregado. */
  function aplicar(e) {
    let retirou = false;
    for (const f of FORNECEDORES) {
      try {
        if (e[f] && !ligado[f] && permitido[f]()) { ligado[f] = true; ligar[f](); }
        else if (!e[f] && ligado[f]) { ligado[f] = false; retirou = true; desligar[f](); }
      } catch { /* um fornecedor não afeta o outro nem o contato */ }
    }
    apagarCookies(e);
    return retirou;
  }

  /* ---------- Intenção de contato, informada por site.js. Cliques anteriores ao aceite não são guardados ---------- */
  const enviar = {
    google(canal) { if (cfg.google[canal]) gtag('event', 'conversion', { send_to: cfg.google.id + '/' + cfg.google[canal] }); },
    meta(canal) { window.fbq('track', 'Contact', { channel: canal }); }
  };
  addEventListener('site:intencao_contato', e => {
    const { canal } = e.detail || {};
    if (canal !== 'whatsapp' && canal !== 'telefone') return;
    for (const f of FORNECEDORES) if (ligado[f]) try { enviar[f](canal); } catch { /* segue sem medir */ }
  });

  /* ---------- Painel ---------- */
  const painel = $('consentimento'), detalhes = $('consentimento-detalhes'), personalizar = $('consentimento-personalizar'), rever = $('consentimento-rever');
  const caixa = f => $('consentimento-' + f);
  const temRascunho = () => !!($('rascunho') && $('rascunho').value.trim());
  function medirPainel() {
    const raiz = document.documentElement.style, barra = document.querySelector('.barra');
    raiz.setProperty('--barra', (barra ? barra.offsetHeight : 0) + 'px');
    raiz.setProperty('--painel', (painel.hidden ? 0 : painel.offsetHeight + 16) + 'px');
  }
  function detalhar(abrir) { detalhes.hidden = !abrir; personalizar.setAttribute('aria-expanded', abrir); medirPainel(); }
  function mostrar(abrir) {
    for (const f of FORNECEDORES) caixa(f).checked = !!(escolha && escolha[f]);   // sem escolha, desmarcadas
    painel.hidden = !abrir;
    detalhar(false);
  }
  function receber(nova) {                                  // desta aba ou de outra
    escolha = nova;
    const retirou = aplicar(nova || NEGADO);
    if (retirou && !temRascunho()) { location.reload(); return; }
    $('consentimento-perguntas').hidden = retirou; $('consentimento-recarregar').hidden = !retirou;
    mostrar(retirou || (!nova && cfg.elegivel));
    if (retirou) $('consentimento-recarregar').querySelector('button').focus();   // há rascunho: a pessoa decide quando recarregar
  }
  function decidir(e) {
    const vindoDoRodape = painel.dataset.rever;
    gravar(e);
    receber(e);
    if (vindoDoRodape && painel.hidden) rever.focus({ preventScroll: true });
    delete painel.dataset.rever;
  }
  const todos = valor => Object.fromEntries(['google', 'meta'].map(f => [f, valor && FORNECEDORES.includes(f)]));
  $('consentimento-aceitar').addEventListener('click', () => decidir(todos(true)));
  $('consentimento-recusar').addEventListener('click', () => decidir(todos(false)));
  personalizar.addEventListener('click', () => detalhar(detalhes.hidden));
  $('consentimento-salvar').addEventListener('click', () => decidir({ ...NEGADO, ...Object.fromEntries(FORNECEDORES.map(f => [f, caixa(f).checked])) }));
  $('consentimento-recarregar').querySelector('button').addEventListener('click', () => location.reload());
  rever.addEventListener('click', () => {
    const aviso = $('aviso-wa'); if (aviso && aviso.classList.contains('visivel')) $('aviso-wa-fechar').click();   // os dois não aparecem juntos
    painel.dataset.rever = '1'; mostrar(true); $('consentimento-titulo').focus();
  });
  painel.addEventListener('keydown', e => {                 // fechar não vale como escolha
    if (e.key === 'Escape' && painel.dataset.rever && $('consentimento-recarregar').hidden) { mostrar(false); delete painel.dataset.rever; rever.focus({ preventScroll: true }); }
  });
  addEventListener('resize', medirPainel);
  addEventListener('storage', e => { if (e.key === CHAVE || e.key === null) receber(ler()); });
  // Página guardada na memória pelo navegador: a escolha pode ter mudado ou vencido
  addEventListener('pageshow', e => { if (e.persisted) { const nova = ler(); if (JSON.stringify(nova) !== JSON.stringify(escolha)) receber(nova); } });

  rever.parentElement.hidden = false;
  aplicar(escolha || NEGADO);
  // Espera a fonte, para o painel não mudar de altura depois de aparecer
  Promise.race([document.fonts ? document.fonts.ready : 0, new Promise(r => setTimeout(r, 2000))])
    .then(() => { if (painel.hidden) mostrar(!escolha && cfg.elegivel); });
})();
