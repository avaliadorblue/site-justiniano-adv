/* Comportamento comum a todas as páginas. Sem dependências e sem envio de dados a servidor.
   O número do WhatsApp vem do site.config.json (o build troca {{WHATSAPP}}). */
(function () {
  'use strict';
  var WHATSAPP = '{{WHATSAPP}}';
  var area = document.body.dataset.area || '';
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Rastreamento ----------
     Cada ação gera um evento no dataLayer (Google Tag Manager) e um CustomEvent "site:<evento>".
     Nome, telefone, resumo e respostas NUNCA entram nos eventos. */
  function rastrear(evento, extra) {
    var dados = { event: evento, area_juridica: area, pagina: location.pathname };
    for (var k in extra) dados[k] = extra[k];
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(dados);
    window.dispatchEvent(new CustomEvent('site:' + evento, { detail: dados }));
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var local = a.closest('header') ? 'cabecalho' : a.closest('.fixed') ? 'botao_fixo' : a.closest('footer') ? 'rodape' : 'conteudo';
    if (a.href.indexOf('https://wa.me/') === 0) rastrear('clique_whatsapp', { origem: local });
    else if (a.href.indexOf('tel:') === 0) rastrear('clique_telefone', { origem: local });
    else if (a.href.indexOf('https://www.instagram.com/') === 0) rastrear('clique_instagram', { origem: local });
    else if (/^https:\/\/(share\.google|maps\.app\.goo\.gl|g\.page|g\.co|(www\.|maps\.)?google\.com)\//.test(a.href)) rastrear('clique_google', { origem: local });
  });

  /* ---------- Menu móvel ---------- */
  var botao = $('menu-botao'), menu = $('menu-movel'), icone = $('menu-icone');
  function alternarMenu(abrir) {
    menu.classList.toggle('hidden', !abrir);
    botao.setAttribute('aria-expanded', abrir);
    botao.setAttribute('aria-label', abrir ? 'Fechar menu' : 'Abrir menu');
    icone.setAttribute('d', abrir ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16');
  }
  var menuAberto = function () { return botao.getAttribute('aria-expanded') === 'true'; };
  botao.addEventListener('click', function () { alternarMenu(!menuAberto()); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) alternarMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menuAberto()) { alternarMenu(false); botao.focus(); }
  });

  /* ---------- FAQ: uma resposta aberta por vez ---------- */
  var perguntas = document.querySelectorAll('.faq-pergunta');
  perguntas.forEach(function (p) {
    p.addEventListener('click', function () {
      var abrir = p.getAttribute('aria-expanded') !== 'true';
      perguntas.forEach(function (outra) {
        var aberta = outra === p && abrir;
        outra.setAttribute('aria-expanded', aberta);
        $(outra.getAttribute('aria-controls')).classList.toggle('aberta', aberta);
      });
    });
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

  /* ---------- Formulário: valida, monta a mensagem e abre o WhatsApp ---------- */
  var VALIDA = {
    nome: function (v) { return /\p{L}.*\p{L}/u.test(v) ? '' : 'Informe o seu nome.'; },
    telefone: function (v) {
      var n = v.replace(/\D/g, '');
      if (v.trim().charAt(0) === '+' && n.indexOf('55') !== 0) return n.length >= 8 && n.length <= 15 ? '' : 'Confira o número com o código do país.';
      if (n.length > 11 && n.indexOf('55') === 0) n = n.slice(2);
      return /^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(n) ? '' : 'Informe o telefone com DDD, por exemplo (11) 99999-9999.';
    },
    resumo: function (v) { return v.trim().length >= 10 ? '' : 'Conte em poucas palavras qual é a situação do imóvel.'; }
  };
  function formatarTelefone(v) {
    var n = v.replace(/\D/g, '');
    if (n.length > 11 && n.indexOf('55') === 0) n = n.slice(2);
    if (v.trim().charAt(0) === '+' && v.replace(/\D/g, '').indexOf('55') !== 0) return v.trim();
    return n.length === 11 ? n.replace(/(..)(.{5})(.{4})/, '($1) $2-$3') : n.length === 10 ? n.replace(/(..)(.{4})(.{4})/, '($1) $2-$3') : v.trim();
  }

  document.querySelectorAll('form[data-lead]').forEach(function (form) {
    var texto = form.elements.namedItem('text');   // mensagem (campo editável ou oculto)
    var editavel = texto.tagName === 'TEXTAREA';
    var aviso = $('f-editada'), refazer = $('f-refazer'), previa = $('t-previa');
    var saudacao = texto.defaultValue;
    var editada = false, iniciado = false;
    var obrigatorios = Array.from(form.querySelectorAll('[data-valida]'));
    form.noValidate = true;                        // os avisos abaixo substituem os do navegador

    function mensagem() {
      var essenciais = [], outras = [];
      form.querySelectorAll('[data-rotulo], [data-grupo]').forEach(function (c) {
        var rotulo = c.dataset.rotulo || c.dataset.grupo, valor;
        if (c.dataset.grupo) valor = Array.from(c.querySelectorAll(':checked')).map(function (x) { return x.value; }).join(', ');
        else valor = c.dataset.valida === 'telefone' ? formatarTelefone(c.value) : c.value.trim();
        if (valor) (c.dataset.valida ? essenciais : outras).push(rotulo + ': ' + valor);
      });
      if (!essenciais.length && !outras.length) return saudacao;
      return saudacao + '\n\n' + ['Área: ' + area].concat(essenciais, outras).join('\n');
    }
    function atualizar() {
      if (!editada) texto.value = mensagem();
      if (aviso) aviso.hidden = !editada;
      if (previa) previa.textContent = texto.value;
    }
    function validar(campo) {
      var erro = VALIDA[campo.dataset.valida](campo.value), p = $('e-' + campo.id);
      p.textContent = erro; p.hidden = !erro;
      if (erro) campo.setAttribute('aria-invalid', 'true'); else campo.removeAttribute('aria-invalid');
      return !erro;
    }

    form.addEventListener('input', function (e) {
      if (!iniciado) { iniciado = true; rastrear('formulario_inicio', { formulario: form.id }); }
      if (editavel && e.target === texto) editada = texto.value !== mensagem();
      if (e.target.getAttribute('aria-invalid')) validar(e.target);
      atualizar();
    });
    form.addEventListener('change', function (e) {
      // "Ainda não reuni nada" (última opção) e os demais documentos não ficam marcados juntos
      var grupo = e.target.closest('[data-exclusivo]');
      if (grupo && e.target.checked) {
        var op = Array.from(grupo.querySelectorAll('input')), ultima = op[op.length - 1];
        op.forEach(function (o) { if (o !== e.target && (e.target === ultima || o === ultima)) o.checked = false; });
      }
      if (e.target.dataset.valida === 'telefone') e.target.value = formatarTelefone(e.target.value);
      atualizar();
    });
    if (refazer) refazer.addEventListener('click', function () { editada = false; atualizar(); texto.focus(); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var invalidos = obrigatorios.filter(function (c) { return !validar(c); });
      if (invalidos.length) {
        rastrear('formulario_erro', { formulario: form.id, campos: invalidos.map(function (c) { return c.dataset.valida; }).join(',') });
        invalidos[0].focus({ preventScroll: true });
        invalidos[0].scrollIntoView({ block: 'center' }); // não fica atrás do cabeçalho fixo
        return;
      }
      atualizar();
      var url = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(texto.value.trim() || mensagem());
      rastrear('formulario_whatsapp', { formulario: form.id });
      var aba = window.open(url, '_blank');
      if (aba) aba.opener = null; else location.href = url; // navegadores internos (Instagram, Facebook) bloqueiam nova aba
    });

    // Ao voltar de outra página, o navegador recupera as respostas e o texto editado
    window.addEventListener('pageshow', function () {
      if (editavel && texto.value.trim() && texto.value !== saudacao && texto.value !== mensagem()) editada = true;
      atualizar();
    });
  });

  $('ano').textContent = new Date().getFullYear();
})();
