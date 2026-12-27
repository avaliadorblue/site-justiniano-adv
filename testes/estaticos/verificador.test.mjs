// O verificador do build precisa reprovar cada erro abaixo. Não usa navegador. Uso: npm run test:estatico
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { copiar, rodar, trocar } from '../apoio/copia.mjs';

let dir;
const arq = (...p) => path.join(dir, ...p);
before(() => { dir = copiar('estatico'); const r = rodar('build.mjs', dir); assert.ok(r.ok, r.saida); });
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('o site correto é aprovado', () => { const r = rodar('verificar.mjs', dir); assert.ok(r.ok, r.saida); });

/** Altera um arquivo da cópia, exige a reprovação com a mensagem certa e desfaz. */
function reprova(nome, arquivo, mudar, mensagem) {
  test(nome, () => {
    const alvo = arq(...arquivo.split('/')), original = fs.readFileSync(alvo);
    try {
      const depois = mudar(original.toString('utf8'));
      assert.notEqual(depois, original.toString('utf8'), 'a alteração simulada não mudou o arquivo');
      fs.writeFileSync(alvo, depois);
      const r = rodar('verificar.mjs', dir);
      assert.equal(r.ok, false, 'o verificador aprovou o erro');
      assert.match(r.saida, mensagem);
    } finally { fs.writeFileSync(alvo, original); }
  });
}
const antesDe = (marca, trecho) => h => h.replace(marca, trecho + marca);
const noCorpo = trecho => antesDe('</footer>', trecho);
const D = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', 'site.config.json'), 'utf8')).dominio;

// Links e recursos
reprova('link interno quebrado', 'dist/inventario.html', noCorpo('<a href="/nao-existe">x</a>'), /destino inexistente \/nao-existe/);
reprova('âncora de outra página', 'dist/inventario.html', noCorpo('<a href="/usucapiao#nao-existe">x</a>'), /âncora inexistente/);
reprova('URL absoluta do próprio domínio sem página', 'dist/index.html', noCorpo(`<a href="${D}/nao-existe">x</a>`), /endereço absoluto sem página/);
reprova('URL absoluta com .html', 'dist/index.html', noCorpo(`<a href="${D}/usucapiao.html">x</a>`), /endereço absoluto sem página/);
reprova('URL absoluta com âncora inexistente', 'dist/index.html', noCorpo(`<a href="${D}/usucapiao#nada">x</a>`), /endereço absoluto com âncora/);
reprova('próprio domínio sem www ou em http', 'dist/index.html', noCorpo(`<a href="${D.replace('https://www.', 'http://')}/usucapiao">x</a>`), /endereço do próprio site fora de/);
reprova('srcset com arquivo ausente', 'dist/index.html', h => h.replace(/srcset="[^",]+ 480w/, 'srcset="/assets/ausente.webp 480w'), /srcset com recurso inexistente/);
reprova('símbolo de SVG inexistente', 'dist/usucapiao.html', h => h.replace('#logo-nome', '#logo-antigo'), /símbolo de SVG inexistente/);
reprova('fonte ausente no CSS', 'dist/usucapiao.html', h => h.replace(/url\([^)]*montserrat[^)]*\)/, 'url(/assets/outra.woff2)'), /url\(\) do CSS inexistente/);
reprova('FAQ ou rótulo sem destino', 'dist/inventario.html', h => h.replace('id="faq-2"', 'id="faq-x"'), /aponta para id inexistente "faq-2"/);
reprova('exemplo comentado com arquivo ausente', 'src/paginas/index.html', antesDe('</header>', '<!-- <img src="/assets/logo-justiniano.svg" alt=""> -->\n'), /referência a arquivo ausente src\/assets\/logo-justiniano\.svg/);
// Páginas e indexação
test('página publicada que some', () => {
  const de = arq('dist', 'inventario.html'), para = arq('dist', 'inventario.txt');
  fs.renameSync(de, para);
  try { const r = rodar('verificar.mjs', dir); assert.equal(r.ok, false); assert.match(r.saida, /falta a página inventario\.html/); } finally { fs.renameSync(para, de); }
});
reprova('página de tema disfarçada de institucional', 'dist/inventario.html', h => h.replace('data-tipo="tema"', 'data-tipo="institucional"'), /data-tipo diferente/);
reprova('canonical de outra rota', 'dist/inventario.html', h => h.replace(/(rel="canonical" href="[^"]*)inventario/, '$1usucapiao'), /canonical e og:url/);
reprova('sitemap incompleto', 'dist/sitemap.xml', h => h.replace(/ {2}<url>.*inventario.*\n/, ''), /sitemap\.xml/);
reprova('robots bloqueando o site', 'dist/robots.txt', h => h.replace('Allow: /', 'Disallow: /'), /robots\.txt/);
reprova('404 indexável', 'dist/404.html', h => h.replace('content="noindex"', 'content="index"'), /404 deve ter noindex/);
// Contato, privacidade e medição
reprova('mensagem no link do WhatsApp', 'dist/inventario.html', h => h.replace(/(wa\.me\/\d+)"/, '$1?text=Ol%C3%A1"'), /link do WhatsApp com texto ou parâmetro/);
reprova('link do WhatsApp escrito à mão', 'src/parciais/contato.html', s => s + '<a href="https://wa.me/5511">x</a>', /use \{\{WA\}\}/);
reprova('link direto fora do aviso, na fonte', 'src/parciais/contato.html', s => s + '<a href="{{WA}}">x</a>', /link direto do WhatsApp fora do aviso/);
reprova('link direto longe do aviso, na página', 'dist/usucapiao.html', h => h.replace('</footer>', h.match(/<a href="https:\/\/wa\.me[^>]*>/)[0] + 'x</a></footer>'), /longe do aviso/);
reprova('aviso de contato sem link de privacidade', 'dist/404.html', h => h.replace(/ <a href="\/privacidade"[^>]*>Como tratamos seus dados<\/a>/, ''), /falta o aviso de contato/);
reprova('link do WhatsApp que revela a página', 'dist/index.html', h => h.replace('noopener noreferrer', 'noopener'), /sem noreferrer/);
reprova('formulário de volta', 'dist/inventario.html', noCorpo('<form method="get"><input name="nome"></form>'), /formulário ou campo com name/);
reprova('WhatsApp com outro número', 'dist/inventario.html', h => h.replace(/wa\.me\/\d+"/, 'wa.me/5511900000000"'), /com outro número/);
reprova('botão de copiar visível antes de site.js', 'dist/inventario.html', h => h.replace('id="copiar" hidden', 'id="copiar"'), /botões da mensagem ausentes ou visíveis/);
reprova('botão de restaurar ausente', 'dist/inventario.html', h => h.replace('id="restaurar"', 'id="outro"'), /botões da mensagem ausentes ou visíveis/);
reprova('mensagem diferente da configurada', 'dist/inventario.html', h => h.replace('>Olá! Conheci', '>Oi! Conheci'), /igual a "mensagemWhatsApp"/);
reprova('campo vazio com placeholder', 'dist/index.html', h => h.replace(/(<textarea id="rascunho")([^>]*>)[^<]*/, '$1 placeholder="x"$2'), /campo com placeholder/);
test('mensagem com símbolos: escapada no HTML e fiel depois de decodificada; acima de 200 caracteres, recusada', () => {
  const c = arq('site.config.json'), antes = fs.readFileSync(c, 'utf8'), com = m => fs.writeFileSync(c, JSON.stringify({ ...JSON.parse(antes), mensagemWhatsApp: m }));
  try {
    com('Imóvel "A" & <b>B</b> &lt; </textarea>');
    for (const s of ['build.mjs', 'verificar.mjs']) { const r = rodar(s, dir); assert.ok(r.ok, r.saida); }
    assert.ok(fs.readFileSync(arq('dist', 'index.html'), 'utf8').includes('>Imóvel &quot;A&quot; &amp; &lt;b&gt;B&lt;/b&gt; &amp;lt; &lt;/textarea&gt;</textarea>'));
    com('x'.repeat(200)); assert.ok(rodar('build.mjs', dir).ok);
    com('x'.repeat(201)); const r = rodar('build.mjs', dir); assert.equal(r.ok, false); assert.match(r.saida, /mais de 200 caracteres/);
  } finally { fs.writeFileSync(c, antes); assert.ok(rodar('build.mjs', dir).ok); }
});
reprova('página dependente de JavaScript', 'dist/inventario.html', h => h.replace(/<html/, '<html class="js"'), /classe js aplicada antes/);
reprova('script embutido', 'dist/index.html', antesDe('</head>', '<script>document.title</script>'), /script escrito na página/);
reprova('menu sem reserva', 'dist/usucapiao.html', h => h.replace('id="menu-reserva"', 'id="menu-x"'), /menu sem alternativa/);
reprova('CSP afrouxada', 'dist/_headers', h => h.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"), /script-src/);
reprova('campo pendente publicado', 'dist/privacidade.html', noCorpo('<p>CNPJ: a confirmar</p>'), /campo pendente publicado/);
// Títulos, dados estruturados e trilha
reprova('título longo', 'dist/usucapiao.html', h => h.replace(/<title>/, '<title>Usucapião em Itu, Salto, Indaiatuba e Sorocaba '), /title com \d+ caracteres/);
reprova('JSON-LD inválido', 'dist/usucapiao.html', h => h.replace('"@graph":[', '"@graph":'), /JSON-LD inválido/);
reprova('"<" sem escape no JSON-LD', 'dist/usucapiao.html', h => h.replace('"name":"Usucapião"', '"name":"Usuca<b>pião"'), /"<" sem escape/);
reprova('@id que ninguém declara', 'dist/usucapiao.html', h => h.replace('"provider":{"@id":"' + D + '/#escritorio"', '"provider":{"@id":"' + D + '/#outro"'), /âncora inexistente.*#outro/);
reprova('negócio duplicado', 'dist/index.html', antesDe('</head>', '<script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","name":"x"}</script>'), /LocalBusiness duplicado/);
reprova('advogado sem @id', 'dist/index.html', h => h.replace(/"@id": "[^"]*#advogado", /, ''), /advogado deve ser um Person com @id/);
reprova('serviço de outra página', 'dist/usucapiao.html', h => h.replace('"@type":"Service","@id":"' + D + '/usucapiao#servico"', '"@type":"Service","@id":"' + D + '/inventario#servico"'), /JSON-LD do serviço/);
reprova('trilha do JSON-LD diferente da visível', 'dist/usucapiao.html', h => h.replace('aria-current="page">Usucapião', 'aria-current="page">Outro tema'), /trilha visível ausente/);
reprova('fonte não oficial como base legal', 'dist/usucapiao.html', noCorpo('<a href="https://blog.exemplo.com.br/lei" target="_blank" rel="noopener">x</a>'), /não é fonte oficial/);
reprova('barras de prazo em página que não as usa', 'dist/inventario.html', antesDe('</head>', '<style>.anos{gap:3px}</style>'), /barras de prazo em página que não as utiliza/);
reprova('página de tema sem a lista de fontes', 'dist/inventario.html', h => h.replace('Fontes oficiais citadas', 'Fontes'), /falta a lista de fontes oficiais/);
reprova('data de revisão sem confirmação', 'dist/usucapiao.html', noCorpo('<p>Conteúdo revisado em 2026</p>'), /revisor ou data de revisão/);
test('tema com símbolos e perfil do Google com &: HTML escapado, JSON fiel', () => {
  const pag = arq('src', 'paginas', 'usucapiao.html'), cfg = arq('site.config.json'), antes = [pag, cfg].map(f => fs.readFileSync(f));
  const tema = 'Posse & </script><b>"registro"', perfil = 'https://www.google.com/maps/place/x?cid=1&hl=pt';
  try {
    trocar(pag, '{"tema": "Usucapião"}', JSON.stringify({ tema }));
    fs.writeFileSync(cfg, JSON.stringify({ ...JSON.parse(antes[1]), perfilGoogle: perfil }));
    for (const s of ['build.mjs', 'verificar.mjs']) { const r = rodar(s, dir); assert.ok(r.ok, r.saida); }
    const h = fs.readFileSync(arq('dist', 'usucapiao.html'), 'utf8'), blocos = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    assert.equal(blocos[1]['@graph'][0].name, tema);
    assert.equal(blocos[0].sameAs[1], perfil);
    assert.ok(h.includes('aria-current="page">Posse &amp; &lt;/script&gt;&lt;b&gt;&quot;registro&quot;</span>') && h.includes('href="' + perfil.replace('&', '&amp;') + '"'));
  } finally { [pag, cfg].forEach((f, i) => fs.writeFileSync(f, antes[i])); rodar('build.mjs', dir); }
});
test('página de serviço sem tema interrompe o build', () => {
  const pag = arq('src', 'paginas', 'usucapiao.html'), antes = fs.readFileSync(pag);
  try { trocar(pag, '{"tema": "Usucapião"}', '{}'); const r = rodar('build.mjs', dir); assert.equal(r.ok, false); assert.match(r.saida, /"tema" na primeira linha/); }
  finally { fs.writeFileSync(pag, antes); assert.ok(rodar('build.mjs', dir).ok); }
});
reprova('rastreador externo', 'dist/index.html', antesDe('</head>', '<script src="https://www.googletagmanager.com/gtm.js"></script>'), /rastreador ou recurso externo/);
reprova('minuta indexável', 'dist/privacidade.html', h => h.replace('content="noindex"', 'content="index"'), /minuta sem o aviso visível ou sem noindex/);
reprova('promessa vedada', 'dist/index.html', noCorpo('<p>Resultado garantido</p>'), /alegação vedada/);
test('conversão confirmada no cliente', () => {
  const nome = fs.readdirSync(arq('dist', 'assets')).find(f => f.startsWith('site.')), alvo = arq('dist', 'assets', nome), original = fs.readFileSync(alvo, 'utf8');
  try { fs.writeFileSync(alvo, original + ';enviar("generate_lead")'); const r = rodar('verificar.mjs', dir); assert.equal(r.ok, false); assert.match(r.saida, /não pode registrar lead/); } finally { fs.writeFileSync(alvo, original); }
});
reprova('identificador escrito no código', 'src/medicao.js', s => s + "\nconst x = 'GTM-ABCDE12';", /identificador ou segredo escrito/);
// Build: arquivo ausente e marcador esquecido interrompem a geração
for (const [nome, trecho, msg] of [['recurso ausente', '<img src="/assets/fachada.jpg" alt="">', /falta src\/assets\/fachada\.jpg/], ['marcador desconhecido', '{{NAO_EXISTE}}', /marcador não preenchido/]])
  test(`build recusa ${nome}`, () => {
    const copia = copiar('estatico-build');
    trocar(path.join(copia, 'src', 'paginas', 'index.html'), '</header>', trecho + '</header>');
    const r = rodar('build.mjs', copia);
    fs.rmSync(copia, { recursive: true, force: true });
    assert.equal(r.ok, false);
    assert.match(r.saida, msg);
  });

// Localização: mapa único e só depois do clique, endereço igual em todo o site e nenhuma nota inventada
reprova('mapa repetido', 'dist/index.html', noCorpo('<div data-mapa="x"></div>'), /o mapa deve aparecer uma vez/);
for (const p of ['404', 'privacidade', 'inventario']) reprova(`página sem mapa: ${p}`, `dist/${p}.html`, h => h.replace('data-mapa=', 'data-x='), /o mapa deve aparecer uma vez/);
reprova('convite para avaliar repetido', 'dist/index.html', h => h.replace('</footer>', () => h.match(/<div id="avaliacoes">[\s\S]*?<\/div>/)[0].replace('id="avaliacoes"', '') + '</footer>'), /convite para avaliar deve aparecer uma vez/);
reprova('convite para avaliar sem a ressalva', 'dist/404.html', h => h.replace('A avaliação é opcional e pública.', ''), /convite para avaliar/);
reprova('avaliação de outro lugar', 'dist/privacidade.html', h => h.replace('writereview?placeid=ChIJ', 'writereview?placeid=ChIX'), /convite para avaliar/);
reprova('rota repetida', 'dist/index.html', h => h.replace('</footer>', () => h.match(/<a [^>]*href="https:\/\/waze[^>]*>/)[0] + 'x</a></footer>'), /cada rota deve aparecer uma vez/);
reprova('mapa carregado sem clique', 'dist/index.html', noCorpo('<iframe src="https://www.google.com/maps/embed?pb=x" title="Mapa do escritório" loading="lazy"></iframe>'), /quadro no HTML/);
reprova('mapa de outro endereço', 'dist/index.html', h => h.replace('data-mapa="https://www.google.com/', 'data-mapa="https://exemplo.invalid/'), /mapa diferente do configurado/);
reprova('mapa sem o aviso', 'dist/index.html', h => h.replace(' e pode usar cookies.', '.'), /o aviso deve vir antes do botão/);
reprova('botão do mapa visível antes de site.js', 'dist/index.html', h => h.replace('<button type="button" hidden aria-describedby="mapa-aviso"', '<button type="button" aria-describedby="mapa-aviso"'), /deve começar oculto/);
reprova('endereço escrito de outra forma', 'dist/usucapiao.html', noCorpo('<p>Avenida Prudente de Moraes</p>'), /endereço escrito de outra forma/);
reprova('nota nos dados estruturados', 'dist/index.html', h => h.replace('"geo":', '"aggregateRating": {"ratingValue": 5}, "geo":'), /nota ou depoimento/);
for (const [campo, valor, msg] of [['latitude', 23.28, /fora do Brasil/], ['googlePlaceId', 'abc', /googlePlaceId/], ['mapaIncorporado', 'https://exemplo.invalid/', /Incorporar um mapa/], ['horario', { abre: '18:00', fecha: '09:00', texto: '18h00 09h00' }, /"horario"/]])
  test(`build recusa ${campo} inválido`, () => {
    const c = arq('site.config.json'), antes = fs.readFileSync(c, 'utf8');
    try { fs.writeFileSync(c, JSON.stringify({ ...JSON.parse(antes), [campo]: valor })); const r = rodar('build.mjs', dir); assert.equal(r.ok, false); assert.match(r.saida, msg); }
    finally { fs.writeFileSync(c, antes); assert.ok(rodar('build.mjs', dir).ok); }
  });
