/* Camada OPCIONAL de medição de anúncios. Só entra em dist/ com "midia.ativa": true no site.config.json.
   Independe de site.js: se falhar, os contatos e a triagem continuam iguais.
   Antes de "Aceitar" nada é carregado, guardado em fila ou enviado. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cfg;
  try { cfg = JSON.parse($('midia-config').textContent); } catch (e) { return; }
  var painel = $('midia-escolha'), gerir = $('midia-gerir'), estado = $('midia-estado');
  if (!painel || !gerir || !estado) return;         // sem como escolher ou revogar, não há medição

  var CHAVE = 'justiniano:publicidade';
  // Única ação enviada a terceiros e valores aceitos em cada campo. Qualquer outra coisa é descartada.
  var EVENTO = 'whatsapp_tentativa';
  var CAMPOS = {
    posicao: ['cabecalho', 'abertura', 'contato_direto', 'triagem', 'aviso', 'botao_fixo', 'rodape', 'conteudo'],
    origem: ['direta', 'apos_triagem']
  };
  var paginaMedida = /^(inicial|tema)$/.test(document.body.dataset.tipo); // 404 e aviso de privacidade: só a gestão da escolha
  var escolha = null, carregado = false, rascunho = false, abertoPor = null;

  function ler() {
    try {
      var g = JSON.parse(localStorage.getItem(CHAVE));
      return g && g.versao === cfg.versao && /^(aceita|recusada)$/.test(g.escolha) ? g.escolha : null;
    } catch (e) { return null; }
  }
  function guardar() {
    try { localStorage.setItem(CHAVE, JSON.stringify({ versao: cfg.versao, escolha: escolha })); } catch (e) { /* vale só nesta página */ }
  }
  function mostrarEstado() {
    estado.textContent = escolha === 'aceita' ? 'Autorizada' : escolha === 'recusada' ? 'Não autorizada' : 'Sem escolha: desativada';
  }
  function mostrarPainel(abrir) { painel.hidden = !abrir; }

  /* ---------- Google: Tag Manager OU Google Ads direto, nunca os dois (o build impede) ---------- */
  function gtag() { window.dataLayer.push(arguments); }
  function script(url) {
    var s = document.createElement('script');
    s.async = true; s.src = url; s.referrerPolicy = 'origin';
    document.head.appendChild(s);
  }
  function carregarGoogle() {
    if (!cfg.gtm && !cfg.googleAds) return;
    window.dataLayer = [];                          // nasce aqui: não há eventos anteriores à escolha
    gtag('consent', 'default', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'denied', analytics_storage: 'denied' });
    if (cfg.gtm) {
      window.dataLayer.push({ 'gtm.blocklist': ['customScripts', 'nonGooglePixels'] });
      window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      script('https://www.googletagmanager.com/gtm.js?id=' + cfg.gtm);
      return;
    }
    gtag('js', new Date());
    gtag('set', { page_location: location.origin + '/', page_referrer: '', page_title: 'Site' }); // sem caminho, busca ou título
    gtag('config', cfg.googleAds.id, { send_page_view: false, allow_enhanced_conversions: false, allow_ad_personalization_signals: false });
    script('https://www.googletagmanager.com/gtag/js?id=' + cfg.googleAds.id);
  }

  /* ---------- Envio: uma via por plataforma ---------- */
  function enviarGoogle(d) {
    if (cfg.gtm) window.dataLayer.push({ event: EVENTO, posicao: d.posicao, origem: d.origem });
    else if (cfg.googleAds) gtag('event', 'conversion', { send_to: cfg.googleAds.id + '/' + cfg.googleAds.rotulo });
  }
  // Pixel por imagem: envia só estes campos, sem script da Meta na página e sem captura automática
  function enviarMeta(d) {
    if (!cfg.metaPixel) return;
    var i = new Image(1, 1);
    i.referrerPolicy = 'no-referrer';
    i.src = 'https://www.facebook.com/tr?id=' + cfg.metaPixel + '&ev=TentativaWhatsApp&cd[posicao]=' + d.posicao + '&cd[origem]=' + d.origem + '&noscript=1';
  }
  window.addEventListener('site:medicao', function (e) {
    var d = e.detail || {};
    if (d.evento === 'formulario_inicio') rascunho = true;
    if (!carregado || escolha !== 'aceita' || d.evento !== EVENTO || d.repeticao !== 'primeira') return;
    for (var c in CAMPOS) if (CAMPOS[c].indexOf(d[c]) < 0) return;
    [enviarGoogle, enviarMeta].forEach(function (enviar) { try { enviar(d); } catch (x) { /* uma plataforma não afeta a outra */ } });
  });

  /* ---------- Escolha e revogação ---------- */
  function ligar() {
    if (carregado || !paginaMedida) return;
    carregado = true;
    try { carregarGoogle(); } catch (e) { /* o contato não depende disto */ }
  }
  function apagarCookies() {
    var partes = location.hostname.split('.');
    document.cookie.split(';').forEach(function (c) {
      var nome = c.split('=')[0].trim();
      if (!/^(_gcl_|_gac_|_ga|_gid|_fbp|_fbc)/.test(nome)) return;
      var fim = nome + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      document.cookie = fim;
      for (var i = 0; i < partes.length - 1; i++) document.cookie = fim + '; domain=.' + partes.slice(i).join('.');
    });
  }
  function desligar() {
    var estava = carregado;
    carregado = false;
    if (estava && (cfg.gtm || cfg.googleAds)) {
      try { gtag('consent', 'update', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' }); } catch (e) { /* segue */ }
    }
    apagarCookies();
    if (!estava) return false;
    if (!rascunho) { location.reload(); return false; } // descarrega de vez o código do Google
    return true;                                    // há rascunho: a pessoa decide quando recarregar
  }
  function decidir(nova) {
    escolha = nova; guardar(); mostrarEstado();
    var falta = false;
    if (nova === 'aceita') ligar(); else falta = desligar();
    $('midia-perguntas').hidden = falta; $('midia-recarregar-bloco').hidden = !falta;
    if (falta) { $('midia-recarregar').focus(); return; }
    mostrarPainel(false);
    if (abertoPor) abertoPor.focus({ preventScroll: true });
    abertoPor = null;
  }
  $('midia-recusar').addEventListener('click', function () { decidir('recusada'); });
  $('midia-aceitar').addEventListener('click', function () { decidir('aceita'); });
  $('midia-recarregar').addEventListener('click', function () { location.reload(); });
  gerir.addEventListener('click', function () { abertoPor = gerir; mostrarPainel(true); $('midia-titulo').focus(); });
  painel.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !escolha) return;     // fechar não vale como escolha
    mostrarPainel(false); if (abertoPor) abertoPor.focus({ preventScroll: true });
  });
  // Escolha feita em outra aba vale aqui também
  window.addEventListener('storage', function (e) {
    if (e.key !== CHAVE && e.key !== null) return;
    var nova = ler();
    if (nova === escolha) return;
    escolha = nova; mostrarEstado();
    if (nova === 'aceita') ligar(); else desligar();
    mostrarPainel(!nova && paginaMedida);
  });

  escolha = ler();
  mostrarEstado();
  $('midia-gestao').hidden = false;
  if (escolha === 'aceita') ligar();
  else if (!escolha && paginaMedida) mostrarPainel(true);
})();
