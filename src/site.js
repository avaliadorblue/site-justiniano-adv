/* Comportamento comum a todas as páginas. Sem dependências e sem envio de dados a servidor.
   Os links do WhatsApp são gerados pelo build, só com a saudação da página; este script não os altera. */
(function () {
  'use strict';
  var area = document.body.dataset.area || '';
  var $ = function (id) { return document.getElementById(id); };
  /* O HTML funciona sozinho. Cada bloco prepara seus eventos e guarda aqui a troca visual,
     feita só no fim: se algo falhar antes, a página continua com links, navegação e FAQ abertos. */
  var ativacoes = [];

  /* ---------- Medição própria ----------
     Uma ação gera um único CustomEvent "site:medicao", que não sai do navegador nem fica guardado.
     Só passam os campos e valores desta lista: nada digitado, nenhum endereço, título ou assunto.
     São tentativas: o site não sabe se a mensagem foi enviada nem se o escritório a recebeu. */
  var EVENTOS = {
    triagem_aberta: [], formulario_inicio: [], formulario_erro: ['motivo'], resumo_copiado: [],
    whatsapp_tentativa: ['posicao', 'origem', 'repeticao'], clique_telefone: ['posicao', 'origem'],
    clique_instagram: ['posicao'], clique_google: ['posicao']
  };
  var VALORES = {
    posicao: ['cabecalho', 'abertura', 'contato_direto', 'triagem', 'aviso', 'botao_fixo', 'rodape', 'conteudo'],
    origem: ['direta', 'apos_triagem'],
    repeticao: ['primeira', 'repetida'],
    motivo: ['telefone_invalido', 'resumo_vazio']
  };
  var triagemUsada = false, tentativas = 0, ultimaTentativa = -Infinity, ultimoLink;
  function medir(evento, campos) {
    try {                                          // falha na medição nunca atinge o contato
      var dados = { evento: evento, pagina: document.body.dataset.pagina, tipo_pagina: document.body.dataset.tipo };
      EVENTOS[evento].forEach(function (c) { if (VALORES[c].indexOf(campos[c]) >= 0) dados[c] = campos[c]; });
      window.dispatchEvent(new CustomEvent('site:medicao', { detail: Object.freeze(dados) }));
    } catch (e) { /* segue sem medir */ }
  }
  function posicao(a) {
    return a.closest('header') ? 'cabecalho' : a.closest('#aviso-wa') ? 'aviso' : a.closest('.contato-rapido') ? 'botao_fixo'
      : a.closest('form[data-lead]') ? 'triagem' : a.closest('#contato-direto') ? 'contato_direto'
      : a.closest('footer') ? 'rodape' : a.closest('#inicio') ? 'abertura' : 'conteudo';
  }
  function aoClicar(e) {
    if (e.type === 'auxclick' && e.button !== 1) return; // botão do meio também abre o link
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var campos = { posicao: posicao(a), origem: triagemUsada ? 'apos_triagem' : 'direta' };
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

    ativacoes.push(function () { if ($('menu-link')) $('menu-link').hidden = true; botao.hidden = false; });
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
    document.documentElement.classList.add('js');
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

  /* ---------- Formulário: monta o resumo, permite editar e copiar ---------- */
  function erroTelefone(v) {
    var n = v.replace(/\D/g, '');
    if (!n) return 'Informe o telefone ou desmarque a opção acima.';
    if (v.trim().charAt(0) === '+' && n.indexOf('55') !== 0) return n.length >= 8 && n.length <= 15 ? '' : 'Confira o número com o código do país.';
    if (n.length > 11 && n.indexOf('55') === 0) n = n.slice(2);
    return /^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(n) ? '' : 'Informe o telefone com DDD, por exemplo (11) 99999-9999.';
  }
  function formatarTelefone(v) {
    var n = v.replace(/\D/g, '');
    if (n.length > 11 && n.indexOf('55') === 0) n = n.slice(2);
    if (v.trim().charAt(0) === '+' && v.replace(/\D/g, '').indexOf('55') !== 0) return v.trim();
    return n.length === 11 ? n.replace(/(..)(.{5})(.{4})/, '($1) $2-$3') : n.length === 10 ? n.replace(/(..)(.{4})(.{4})/, '($1) $2-$3') : v.trim();
  }

  var ESTADO = {
    segue: 'O resumo acompanha suas respostas.',
    editado: 'Você editou o resumo. Novas respostas não alteram o texto.'
  };

  /* O rascunho fica só na memória da página: sem storage, sem links e sem eventos com conteúdo. */
  document.querySelectorAll('form[data-lead]').forEach(function (form) {
    var texto = $('f-texto'), estado = $('f-estado'), refazer = $('f-refazer');
    var previa = $('f-previa'), copiar = $('f-copiar'), aviso = $('f-aviso');
    var editado = false, iniciado = false;
    // Nenhum campo é obrigatório. O telefone só é pedido, incluído e conferido se o visitante marcar a opção.
    var querTelefone = $('f-quer-telefone'), telefone = $('f-telefone'), telefoneBloco = $('f-telefone-bloco'), telefoneErro = $('e-f-telefone');

    function resumo() {
      var linhas = [];
      form.querySelectorAll('[data-rotulo], [data-grupo]').forEach(function (c) {
        var valor;
        if (c === telefone) valor = querTelefone.checked ? formatarTelefone(c.value) : '';
        else if (c.dataset.grupo) valor = Array.from(c.querySelectorAll(':checked')).map(function (x) { return x.value; }).join(', ');
        else valor = c.value.trim();
        if (valor) linhas.push((c.dataset.rotulo || c.dataset.grupo) + ': ' + valor);
      });
      return linhas.length ? ['Área: ' + area].concat(linhas).join('\n') : '';
    }
    function atualizar() {
      if (!editado) texto.value = resumo();        // depois da primeira edição, só "Refazer" altera o texto
      estado.textContent = editado ? ESTADO.editado : ESTADO.segue;
      refazer.hidden = !editado;
    }
    function mostrarErro(erro) {
      telefoneErro.textContent = erro; telefoneErro.hidden = !erro;
      if (erro) telefone.setAttribute('aria-invalid', 'true'); else telefone.removeAttribute('aria-invalid');
    }
    function exibirTelefone() {
      telefoneBloco.hidden = !querTelefone.checked;
      if (!querTelefone.checked) mostrarErro('');
    }

    form.addEventListener('input', function (e) {
      if (!iniciado) { iniciado = triagemUsada = true; medir('formulario_inicio'); }
      if (e.target === texto) editado = true;
      if (e.target === telefone && telefone.getAttribute('aria-invalid')) mostrarErro(erroTelefone(telefone.value));
      aviso.textContent = '';
      atualizar();
    });
    // O navegador rola só até o cursor: mostra o campo de várias linhas por inteiro, fora do cabeçalho e da barra
    form.addEventListener('focusin', function (e) { if (e.target.tagName === 'TEXTAREA') e.target.scrollIntoView({ block: 'nearest' }); });
    form.addEventListener('change', function (e) {
      // "Ainda não reuni nada" (última opção) e os demais documentos não ficam marcados juntos
      var grupo = e.target.closest('[data-exclusivo]');
      if (grupo && e.target.checked) {
        var op = Array.from(grupo.querySelectorAll('input')), ultima = op[op.length - 1];
        op.forEach(function (o) { if (o !== e.target && (e.target === ultima || o === ultima)) o.checked = false; });
      }
      if (e.target === querTelefone) { exibirTelefone(); if (querTelefone.checked) telefone.focus(); }
      if (e.target === telefone) {
        telefone.value = formatarTelefone(telefone.value);
        mostrarErro(telefone.value.trim() ? erroTelefone(telefone.value) : '');
      }
      atualizar();
    });
    refazer.addEventListener('click', function () { editado = false; aviso.textContent = ''; atualizar(); texto.focus(); });
    var organizar = $('organizar');
    if (organizar) organizar.addEventListener('toggle', function aoAbrir() {
      if (!organizar.open) return;
      organizar.removeEventListener('toggle', aoAbrir); // conta uma abertura por visita à página
      medir('triagem_aberta');
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); }); // o formulário nunca é enviado, nem com Enter

    function copiaManual() {
      texto.focus(); texto.select();
      aviso.textContent = 'O navegador não permitiu a cópia automática. O resumo está selecionado: use Copiar no menu do celular ou Ctrl+C (Cmd+C no Mac).';
    }
    copiar.addEventListener('click', function () {
      if (!previa.open) {                          // só copia o que está à vista
        previa.open = true; texto.focus();
        aviso.textContent = 'Confira o resumo e toque de novo em Copiar resumo.';
        return;
      }
      if (!texto.value.trim()) {
        medir('formulario_erro', { motivo: 'resumo_vazio' });
        texto.focus();
        aviso.textContent = 'O resumo está vazio, por isso não há o que copiar. ' + (editado ? 'Escreva algo ou use "Refazer com as respostas".' : 'Responda às perguntas ou escreva o texto.') + ' Se preferir, abra o WhatsApp só com a saudação.';
        return;
      }
      // Texto montado pelas respostas: confere o telefone, se informado. Texto editado: vale a escolha do visitante.
      var erro = !editado && querTelefone.checked ? erroTelefone(telefone.value) : '';
      if (erro) {
        medir('formulario_erro', { motivo: 'telefone_invalido' });
        mostrarErro(erro);
        aviso.textContent = 'Confira o telefone alternativo antes de copiar.';
        telefone.focus({ preventScroll: true });
        telefone.scrollIntoView({ block: 'center' }); // não fica atrás do cabeçalho fixo
        return;
      }
      if (!navigator.clipboard || !navigator.clipboard.writeText) { copiaManual(); return; }
      navigator.clipboard.writeText(texto.value).then(function () {
        aviso.textContent = 'Resumo copiado. Abra o WhatsApp e cole na conversa.';
        medir('resumo_copiado');
      }, copiaManual);
    });

    // Voltar ou recarregar: se a página não ficou na memória, descarta o que o navegador restaurou.
    // Sem isso, um resumo apagado voltaria a ser montado com as respostas recuperadas.
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    function descartar() {
      if (iniciado || !nav || (nav.type !== 'back_forward' && nav.type !== 'reload')) return;
      form.reset(); exibirTelefone(); atualizar();
    }
    descartar();
    window.addEventListener('pageshow', function (e) { if (!e.persisted) descartar(); });
    ativacoes.push(function () {
      var semJs = form.parentNode.querySelector('[data-sem-js]');
      if (semJs) semJs.hidden = true;
      form.hidden = false;
    });
  });

  if ($('ano')) $('ano').textContent = new Date().getFullYear();
  ativacoes.forEach(function (ativar) { ativar(); });
})();
