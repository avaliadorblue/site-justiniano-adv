/* Comportamento comum a todas as páginas. Sem dependências e sem envio de dados a servidor.
   Os links do WhatsApp são gerados pelo build só com o número do escritório, sem texto nem origem; este script não os altera.
   Nas páginas com aviso de contato, são dois: "Abrir WhatsApp", junto do aviso, e "Abrir de novo", depois da tentativa.
   O mapa do Google existe em todas as páginas e só é pedido no clique; a CSP aceita quadros apenas de www.google.com. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  /* O HTML funciona sozinho. Cada bloco prepara seus eventos e guarda aqui a troca visual,
     feita só no fim: se algo falhar antes, a página continua com links, navegação e FAQ abertos. */
  var ativacoes = [];

  /* ---------- Intenção de contato ----------
     Abrir um link do WhatsApp ou do telefone gera um único CustomEvent "site:intencao_contato", com o canal e a posição na página.
     Não sai do navegador. Só src/medicao.js o escuta, e só com anúncios ligados e autorizados. Nenhum texto, endereço ou assunto entra.
     É uma intenção: o site não sabe se a mensagem foi enviada ou se a ligação aconteceu. */
  var POSICOES = ['cabecalho', 'abertura', 'contato_direto', 'aviso', 'botao_fixo', 'rodape', 'conteudo'];
  var ultimaIntencao = -Infinity, ultimoLink;
  function sinalizar(canal, a, quando) {
    // Dois toques no mesmo link em menos de um segundo são a mesma ação
    var repetido = a === ultimoLink && quando - ultimaIntencao <= 1000, onde = posicao(a);
    ultimaIntencao = quando; ultimoLink = a;
    if (repetido || POSICOES.indexOf(onde) < 0) return;
    try {                                          // falha na medição nunca atinge o contato
      window.dispatchEvent(new CustomEvent('site:intencao_contato', { detail: Object.freeze({ canal: canal, posicao: onde }) }));
    } catch (e) { /* segue sem medir */ }
  }
  function posicao(a) {
    return a.closest('header') ? 'cabecalho' : a.closest('#aviso-wa') ? 'aviso' : a.closest('.contato-rapido') ? 'botao_fixo'
      : a.closest('#contato-direto') ? 'contato_direto'
      : a.closest('footer') ? 'rodape' : a.closest('#inicio') ? 'abertura' : 'conteudo';
  }
  function aoClicar(e) {
    if (!e.isTrusted || (e.type === 'auxclick' && e.button !== 1)) return; // botão do meio também abre o link
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    if (a.href.indexOf('https://wa.me/') === 0) { sinalizar('whatsapp', a, e.timeStamp); avisarWhatsapp(); }
    else if (a.href.indexOf('tel:') === 0) sinalizar('telefone', a, e.timeStamp);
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
      avisoWaTexto.textContent = 'Se o WhatsApp não abriu, tente de novo ou ligue para o escritório.';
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

  /* ---------- Mapa do Google: só depois do clique ----------
     O endereço vem do build. A escolha vale para esta página: não é gravada nem autoriza publicidade. */
  document.querySelectorAll('[data-mapa]').forEach(function (area) {
    var exibir = area.querySelector('button');
    if (!exibir) return;
    exibir.addEventListener('click', function () {
      if (area.querySelector('iframe')) return;
      var q = document.createElement('iframe');
      q.title = 'Mapa do Google com a localização da Justiniano Advocacia e Consultoria, em Itu/SP';
      q.width = '600'; q.height = '450';
      q.className = 'block h-[20rem] w-full rounded-lg border-0 sm:h-[25rem]';
      q.setAttribute('loading', 'lazy');
      q.allowFullscreen = true;
      q.referrerPolicy = 'strict-origin-when-cross-origin';
      q.src = area.dataset.mapa;
      area.classList.remove('p-6');
      area.replaceChildren(q);
      area.focus({ preventScroll: true });         // o botão saiu: o próximo Tab entra no mapa
    });
    ativacoes.push(function () { exibir.hidden = false; });
  });

  /* ---------- Mensagem sugerida: só copia ou restaura quando a pessoa pede ----------
     O texto fica no campo: não vai para links, eventos, armazenamento nem servidor. Se for apagado, continua apagado. */
  const campo = $('rascunho'), estado = $('estado'), copiar = $('copiar'), restaurar = $('restaurar');
  if (campo && estado) {
    if (copiar) {
      copiar.addEventListener('click', async () => {
        if (!campo.value.trim()) {
          estado.textContent = 'Digite uma mensagem ou restaure o texto original.';
          campo.focus();
          return;
        }
        try {
          await navigator.clipboard.writeText(campo.value);
          estado.textContent = 'Mensagem copiada. Abra o WhatsApp e cole o texto na conversa.';
        } catch {
          campo.focus();
          campo.select();
          estado.textContent = 'Não foi possível copiar automaticamente. Selecione o texto e use a opção Copiar do seu dispositivo.';
        }
      });
      ativacoes.push(() => { copiar.hidden = false; });
    }
    if (restaurar) {
      restaurar.addEventListener('click', () => {
        campo.value = campo.defaultValue;
        estado.textContent = 'Mensagem original restaurada.';
        campo.focus();
      });
      ativacoes.push(() => { restaurar.hidden = false; });
    }
  }

  if ($('ano')) $('ano').textContent = new Date().getFullYear();
  ativacoes.forEach(function (ativar) { ativar(); });
  document.documentElement.classList.add('js');    // por último: recolhe o FAQ e oculta o menu de reserva
})();
