/* Comportamento comum a todas as páginas. Sem dependências e sem envio de dados a servidor.
   Os links do WhatsApp são gerados pelo build, só com o número; este script não os altera. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  /* O HTML funciona sozinho. Cada bloco prepara seus eventos e guarda aqui a troca visual,
     feita só no fim: se algo falhar antes, a página continua com links, navegação e FAQ abertos. */
  var ativacoes = [];

  /* ---------- Medição própria ----------
     Uma ação gera um único CustomEvent "site:medicao", que não sai do navegador nem fica guardado.
     Só passam os campos e valores desta lista: nada digitado, nenhum endereço, título ou assunto.
     São tentativas: o site não sabe se a mensagem foi enviada nem se o escritório a recebeu. */
  var EVENTOS = {
    whatsapp_tentativa: ['posicao', 'repeticao'], clique_telefone: ['posicao'],
    clique_instagram: ['posicao'], clique_google: ['posicao']
  };
  var VALORES = {
    posicao: ['cabecalho', 'abertura', 'contato_direto', 'aviso', 'botao_fixo', 'rodape', 'conteudo'],
    repeticao: ['primeira', 'repetida']
  };
  var tentativas = 0, ultimaTentativa = -Infinity, ultimoLink;
  function medir(evento, campos) {
    try {                                          // falha na medição nunca atinge o contato
      var dados = { evento: evento, pagina: document.body.dataset.pagina, tipo_pagina: document.body.dataset.tipo };
      EVENTOS[evento].forEach(function (c) { if (VALORES[c].indexOf(campos[c]) >= 0) dados[c] = campos[c]; });
      window.dispatchEvent(new CustomEvent('site:medicao', { detail: Object.freeze(dados) }));
    } catch (e) { /* segue sem medir */ }
  }
  function posicao(a) {
    return a.closest('header') ? 'cabecalho' : a.closest('#aviso-wa') ? 'aviso' : a.closest('.contato-rapido') ? 'botao_fixo'
      : a.closest('#contato-direto') ? 'contato_direto'
      : a.closest('footer') ? 'rodape' : a.closest('#inicio') ? 'abertura' : 'conteudo';
  }
  function aoClicar(e) {
    if (e.type === 'auxclick' && e.button !== 1) return; // botão do meio também abre o link
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var campos = { posicao: posicao(a) };
    if (a.href.indexOf('https://wa.me/') === 0) {
      // Dois toques no mesmo link em menos de um segundo são a mesma tentativa; reabrir depois é "repetida"
      if (a !== ultimoLink || e.timeStamp - ultimaTentativa > 1000) {
        campos.repeticao = tentativas++ ? 'repetida' : 'primeira';
        medir('whatsapp_tentativa', campos);
      }
      ultimaTentativa = e.timeStamp; ultimoLink = a;
      avisarWhatsapp();
    }
    else if (a.href.indexOf('tel:') === 0) medir('clique_telefone', campos);
    else if (a.href.indexOf('https://www.instagram.com/') === 0) medir('clique_instagram', campos);
    else if (/^https:\/\/(share\.google|maps\.app\.goo\.gl|g\.page|g\.co|(www\.|maps\.)?google\.com)\//.test(a.href)) medir('clique_google', campos);
  }
  document.addEventListener('click', aoClicar);
  document.addEventListener('auxclick', aoClicar);

  /* ---------- Aviso do WhatsApp ----------
     O site não sabe se o aplicativo abriu nem se a mensagem foi enviada: por isso orienta, sem confirmar nada. */
  var avisoWa = $('aviso-wa'), avisoWaTexto = $('aviso-wa-texto'), avisoWaAcoes = $('aviso-wa-acoes'), avisoWaEspera, origemWa;
  function avisarWhatsapp() {
    if (!avisoWa || !avisoWaTexto || !avisoWaAcoes) return;
    if (!avisoWa.contains(document.activeElement)) origemWa = document.activeElement;
    clearTimeout(avisoWaEspera);
    avisoWaTexto.textContent = '';                 // esvazia antes para que uma nova tentativa seja anunciada
    avisoWaEspera = setTimeout(function () {
      avisoWaTexto.textContent = 'Falta enviar a mensagem no WhatsApp: a conversa só começa depois disso. Se ele não abriu, tente de novo ou ligue.';
      avisoWa.classList.add('visivel');
      avisoWaAcoes.hidden = false;
    }, 150);
  }
  if ($('aviso-wa-fechar')) $('aviso-wa-fechar').addEventListener('click', function () {
    avisoWa.classList.remove('visivel'); avisoWaAcoes.hidden = true; avisoWaTexto.textContent = '';
    if (origemWa && origemWa.focus) origemWa.focus({ preventScroll: true });
  });

  /* ---------- Menu móvel ---------- */
  var botao = $('menu-botao'), menu = $('menu-movel'), icone = $('menu-icone');
  if (botao && menu) {
    var alternarMenu = function (abrir) {
      menu.classList.toggle('hidden', !abrir);
      botao.setAttribute('aria-expanded', abrir);
      botao.setAttribute('aria-label', abrir ? 'Fechar menu' : 'Abrir menu');
      if (icone) icone.setAttribute('d', abrir ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16');
    };
    var menuAberto = function () { return botao.getAttribute('aria-expanded') === 'true'; };
    botao.addEventListener('click', function () { alternarMenu(!menuAberto()); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) alternarMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menuAberto()) { alternarMenu(false); botao.focus(); }
    });

    // Tab além do último link fecha o menu: aberto, ele cobriria o controle que recebeu o foco
    $('topo').addEventListener('focusout', function (e) {
      if (menuAberto() && e.relatedTarget && !this.contains(e.relatedTarget)) alternarMenu(false);
    });

    ativacoes.push(function () { botao.hidden = false; });
  }

  /* ---------- FAQ: uma resposta aberta por vez ---------- */
  var perguntas = Array.from(document.querySelectorAll('.faq-pergunta')).filter(function (texto) { return $(texto.dataset.resposta); }).map(function (texto) {
    var b = document.createElement('button'), resposta = $(texto.dataset.resposta);
    b.type = 'button';
    b.className = texto.className;
    b.innerHTML = texto.innerHTML;
    b.querySelector('.faq-sinal').removeAttribute('hidden');
    b.setAttribute('aria-controls', resposta.id);
    b.setAttribute('aria-expanded', resposta.classList.contains('aberta'));
    return { texto: texto, botao: b, resposta: resposta };
  });
  perguntas.forEach(function (p) {
    p.botao.addEventListener('click', function () {
      var abrir = p.botao.getAttribute('aria-expanded') !== 'true';
      perguntas.forEach(function (outra) {
        var aberta = outra === p && abrir;
        outra.botao.setAttribute('aria-expanded', aberta);
        outra.resposta.classList.toggle('aberta', aberta);
      });
    });
  });
  ativacoes.push(function () {
    perguntas.forEach(function (p) { p.texto.replaceWith(p.botao); });
  });

  /* ---------- Destaca no menu a seção visível ---------- */
  var links = document.querySelectorAll('.nav-link');
  if ('IntersectionObserver' in window) {
    var obs = new IntersectionObserver(function (itens) {
      itens.forEach(function (i) {
        if (!i.isIntersecting) return;
        links.forEach(function (l) {
          if (l.getAttribute('href') === '#' + i.target.id) l.setAttribute('aria-current', 'true');
          else l.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('section[id]').forEach(function (s) { obs.observe(s); });
  }

  /* ---------- Rascunho opcional: só copia quando a pessoa pede ----------
     O texto fica no campo: não vai para links, eventos, armazenamento nem servidor. */
  const copiar = $('copiar');
  if (copiar) {
    const campo = $('rascunho');
    copiar.addEventListener('click', async () => {
      if (!campo.value.trim()) {
        $('estado').textContent = 'Escreva algo para copiar.';
        campo.focus();
        return;
      }
      try {
        await navigator.clipboard.writeText(campo.value);
        $('estado').textContent = 'Texto copiado. Cole no WhatsApp se desejar.';
      } catch {
        campo.focus();
        campo.select();
        $('estado').textContent = 'Selecione e copie o texto manualmente.';
      }
    });
    copiar.closest('details').hidden = false;
  }

  if ($('ano')) $('ano').textContent = new Date().getFullYear();
  ativacoes.forEach(function (ativar) { ativar(); });
  document.documentElement.classList.add('js');    // por último: recolhe o FAQ e oculta o menu de reserva
})();
