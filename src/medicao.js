/* Medição de anúncios. Só entra nas páginas com "ads.ativo" ligado e IDs válidos em site.config.json (CAMPANHAS.md).
   Independe de site.js: se falhar, os contatos continuam iguais. Não lê o texto dos campos; do rascunho, só confere se foi alterado. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let cfg;
  try { cfg = JSON.parse($('medicao-config').textContent); } catch { return; }
  // Prévias, localhost e outros endereços: nem tags nem pergunta
  if (location.protocol !== 'https:' || location.hostname !== cfg.host) return;

  /* ---------- Escolha do visitante: por fornecedor, com versão e validade ----------
     A validade acompanha a escolha também na memória e nunca é renovada na leitura. */
  const CHAVE = 'justiniano:preferencias', DIA = 864e5, FORNECEDORES = ['google', 'meta'].filter(f => cfg[f]);
  const vigente = p => !!p && p.versao === cfg.versao &&
    Number.isFinite(p.validade) && p.validade > Date.now() &&
    p.validade - Date.now() <= cfg.dias * DIA;
  const venceu = p => !!p && p.versao === cfg.versao && Number.isFinite(p.validade) && p.validade <= Date.now();
  let escolha = null, soMemoria = false;                    // soMemoria: o navegador não deixou gravar
  function lerGuardada() {                                  // o que está guardado, ainda sem conferir a validade
    try {
      const p = JSON.parse(localStorage.getItem(CHAVE));
      return p && { versao: p.versao, google: p.google === true, meta: p.meta === true, validade: p.validade };
    } catch { return null; }
  }
  function apagarGuardada() { try { localStorage.removeItem(CHAVE); } catch { /* sem acesso, nada foi guardado */ } }
  function gravar(p) {
    try { localStorage.setItem(CHAVE, JSON.stringify(p)); soMemoria = false; }
    catch { soMemoria = true; apagarGuardada(); }           // vale só nesta página, e nenhuma escolha antiga volta depois
  }

  /* ---------- Endereços ----------
     Só entram parâmetros conhecidos, uma vez cada e com formato e tamanho esperados. Isso não prova que o valor seja inofensivo:
     só impede texto livre, telefone e CPF. Campanha e anúncio levam código neutro, como c01 e a01. */
  const CLIQUE = /^(?=[^\d]*\d)[\w-]{20,200}$/;
  const NEUTROS = { utm_source: /^(google|meta|facebook|instagram)$/, utm_medium: /^(cpc|paid|paid_social|social|organic)$/, utm_campaign: /^[a-z]\d{1,4}$/, utm_content: /^[a-z]\d{1,4}$/, gclid: CLIQUE, gbraid: CLIQUE, wbraid: CLIQUE, fbclid: /^(?=[^\d]*\d)[\w-]{20,500}$/ };
  const neutros = parametros => [...parametros].every(([k, v]) => Object.hasOwn(NEUTROS, k) && NEUTROS[k].test(v) && parametros.getAll(k).length === 1);
  // Google: o assunto da página, a origem e o título não seguem. Só a raiz do site e, se houver, o identificador do clique no anúncio
  const enderecoLimpo = () => {
    const u = new URL('/', location.origin), busca = new URLSearchParams(location.search);
    for (const k of ['gclid', 'gbraid', 'wbraid']) { const v = busca.getAll(k); if (v.length === 1 && CLIQUE.test(v[0])) u.searchParams.set(k, v[0]); }
    return u.href;
  };
  // Meta: o Pixel lê sozinho o endereço completo e o anterior. Qualquer caminho, parâmetro ou fragmento que possa revelar o assunto o impede
  const metaPermitida = () => {
    try {
      const ancora = location.hash.slice(1), anterior = document.referrer && new URL(document.referrer);
      return location.pathname === '/' && neutros(new URLSearchParams(location.search)) && (!ancora || !!$(ancora)) &&
        (!anterior || ((anterior.pathname === '/' || (anterior.origin === location.origin && anterior.pathname === '/privacidade')) && neutros(anterior.searchParams)));
    } catch { return false; }
  };

  /* ---------- Fornecedores: nenhum código externo antes do aceite específico ----------
     "carregado": o código já entrou na página. "ligado": pode enviar agora. */
  const carregado = { google: false, meta: false }, ligado = { google: false, meta: false };
  function carregar(url) { const s = document.createElement('script'); s.async = true; s.src = url; document.head.appendChild(s); }
  function gtag() { window.dataLayer.push(arguments); }   // o Google só reconhece o objeto "arguments"
  const ligar = {
    google() {
      window.dataLayer = window.dataLayer || [];
      gtag('consent', 'default', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted' });
      gtag('js', new Date());
      const neutro = { page_location: enderecoLimpo(), page_title: 'Site', page_referrer: location.origin + '/' };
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
  // Novo aceite com o código já na página: volta a permitir, sem repetir eventos passados
  const religar = {
    google() { gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted' }); },
    meta() { window.fbq('consent', 'grant'); }
  };
  const permitido = {
    google: () => cfg.aqui.google && (carregado.google || !window.google_tag_manager),   // já existe outra tag na página: não conta em dobro
    meta: () => cfg.aqui.meta && (carregado.meta || !window.fbq) && metaPermitida()
  };
  const desligar = {                                       // o que ainda está na fila, à espera do código, também não sai
    google() {
      const fila = window.dataLayer;
      if (!window.google_tag_manager) for (let i = fila.length - 1; i >= 0; i--) if (fila[i][0] === 'event' || (fila[i][0] === 'consent' && fila[i][1] === 'update')) fila.splice(i, 1);
      gtag('consent', 'update', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    },
    meta() {
      const f = window.fbq;
      if (f.callMethod) f('consent', 'revoke');
      else f.queue.splice(0, f.queue.length, ['consent', 'revoke'], ...f.queue.filter(a => a[0] !== 'track' && a[0] !== 'consent'));
    }
  };
  const COOKIES = { google: /^_gcl_|^_gac_/, meta: /^_fb[pc]$/ };
  const autorizado = f => vigente(escolha) && escolha[f];
  function apagarCookies() {
    const partes = location.hostname.split('.');
    for (const c of document.cookie.split(';')) {
      const nome = c.split('=')[0].trim();
      if (!FORNECEDORES.some(f => !autorizado(f) && COOKIES[f].test(nome))) continue;
      const fim = nome + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      document.cookie = fim;
      for (let i = 0; i < partes.length - 1; i++) document.cookie = fim + '; domain=.' + partes.slice(i).join('.');
    }
  }
  function aplicar() {
    const retirados = FORNECEDORES.filter(f => ligado[f] && !autorizado(f));
    for (const f of retirados) ligado[f] = false;           // primeiro bloqueia todos; só depois fala com cada código
    for (const f of retirados) try { desligar[f](); } catch { /* um fornecedor não afeta o outro nem o contato */ }
    apagarCookies();
    for (const f of FORNECEDORES) try {
      if (!autorizado(f) || ligado[f] || !permitido[f]()) continue;
      ligado[f] = true;
      if (carregado[f]) religar[f](); else { carregado[f] = true; ligar[f](); }
    } catch { /* idem */ }
  }

  /* ---------- Validade: conferida por prazo, ao voltar para a página e antes de cada envio ---------- */
  let prazo;
  function agendar() {
    clearTimeout(prazo);
    if (escolha) prazo = setTimeout(sincronizar, Math.min(2147483647, Math.max(0, escolha.validade - Date.now())));   // limite do navegador: cerca de 24 dias
  }
  /** Compara com o que está guardado, que outra aba pode ter mudado, e retira o que venceu. */
  function sincronizar() {
    const guardada = soMemoria ? escolha : lerGuardada(), nova = vigente(guardada) ? guardada : null;
    const igual = nova && escolha ? ['google', 'meta', 'validade'].every(k => nova[k] === escolha[k]) : nova === escolha;
    if (igual) agendar(); else receber(nova, !nova && (venceu(escolha) || venceu(guardada)));
  }

  /* ---------- Intenção de contato, informada por site.js. Cliques sem autorização vigente não são guardados ---------- */
  const enviar = {
    google(canal) { if (cfg.google[canal]) gtag('event', 'conversion', { send_to: cfg.google.id + '/' + cfg.google[canal] }); },
    meta(canal) { if (metaPermitida()) window.fbq('track', 'Contact', { channel: canal }); }
  };
  addEventListener('site:intencao_contato', e => {
    const { canal } = e.detail || {};
    if (canal !== 'whatsapp' && canal !== 'telefone') return;
    if (escolha && !vigente(escolha)) { sincronizar(); return; }   // vencida: este clique não conta, nem depois de um novo aceite
    for (const f of FORNECEDORES) if (ligado[f] && autorizado(f)) try { enviar[f](canal); } catch { /* segue sem medir */ }
  });

  /* ---------- Painel ---------- */
  const painel = $('consentimento'), detalhes = $('consentimento-detalhes'), personalizar = $('consentimento-personalizar'), rever = $('consentimento-rever');
  const caixa = f => $('consentimento-' + f), perguntar = cfg.aqui.google || cfg.aqui.meta;
  const rascunhoAlterado = () => { const r = $('rascunho'); return !!r && r.value !== r.defaultValue; };   // o valor que já vem na página não é edição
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
  /** Nova situação, decidida aqui, em outra aba ou pelo prazo. O envio para antes de qualquer outra coisa. */
  function receber(nova, expirou) {
    escolha = nova;
    aplicar();
    if (expirou && !vigente(lerGuardada())) apagarGuardada();
    agendar();
    const recusouCarregado = !!nova && FORNECEDORES.some(f => carregado[f] && !nova[f]);
    if (recusouCarregado && !rascunhoAlterado()) { location.reload(); return; }
    $('consentimento-perguntas').hidden = recusouCarregado; $('consentimento-recarregar').hidden = !recusouCarregado;
    $('consentimento-expirada').textContent = expirou && perguntar ? 'Sua escolha de privacidade expirou. Você pode escolher novamente. O atendimento continua disponível.' : '';
    mostrar(recusouCarregado || (!nova && perguntar));
    if (recusouCarregado) $('consentimento-recarregar').querySelector('button').focus();   // há edição: a pessoa decide quando recarregar
  }
  function decidir(e) {
    const vindoDoRodape = painel.dataset.rever, nova = { versao: cfg.versao, google: e.google, meta: e.meta, validade: Date.now() + cfg.dias * DIA };
    gravar(nova);
    receber(nova);
    if (vindoDoRodape && painel.hidden) rever.focus({ preventScroll: true });
    delete painel.dataset.rever;
  }
  const todos = valor => Object.fromEntries(['google', 'meta'].map(f => [f, valor && FORNECEDORES.includes(f)]));
  $('consentimento-aceitar').addEventListener('click', () => decidir(todos(true)));
  $('consentimento-recusar').addEventListener('click', () => decidir(todos(false)));
  personalizar.addEventListener('click', () => detalhar(detalhes.hidden));
  $('consentimento-salvar').addEventListener('click', () => decidir({ ...todos(false), ...Object.fromEntries(FORNECEDORES.map(f => [f, caixa(f).checked])) }));
  $('consentimento-recarregar').querySelector('button').addEventListener('click', () => location.reload());
  rever.addEventListener('click', () => {
    const aviso = $('aviso-wa'); if (aviso && aviso.classList.contains('visivel')) $('aviso-wa-fechar').click();   // os dois não aparecem juntos
    painel.dataset.rever = '1'; mostrar(true); $('consentimento-titulo').focus();
  });
  painel.addEventListener('keydown', e => {                 // fechar não vale como escolha
    if (e.key === 'Escape' && painel.dataset.rever && $('consentimento-recarregar').hidden) { mostrar(false); delete painel.dataset.rever; rever.focus({ preventScroll: true }); }
  });
  addEventListener('resize', medirPainel);
  addEventListener('storage', e => { if (e.key === CHAVE || e.key === null) { soMemoria = false; sincronizar(); } });
  addEventListener('pageshow', sincronizar);                // inclusive página guardada na memória pelo navegador
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });

  rever.parentElement.hidden = false;
  const inicial = lerGuardada();
  escolha = vigente(inicial) ? inicial : null;
  if (inicial && !escolha) apagarGuardada();
  aplicar();
  agendar();
  // Espera a fonte, para o painel não mudar de altura depois de aparecer
  Promise.race([document.fonts ? document.fonts.ready : 0, new Promise(r => setTimeout(r, 2000))]).then(() => {
    if (!painel.hidden || escolha || !perguntar) return;
    if (venceu(inicial)) $('consentimento-expirada').textContent = 'Sua escolha de privacidade expirou. Você pode escolher novamente. O atendimento continua disponível.';
    mostrar(true);
  });
})();
