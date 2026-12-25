// Confere o conteúdo de dist/ e interrompe o build se algo estiver faltando
import fs from 'node:fs';
import path from 'node:path';
import { lerAmbiente } from './ambiente.mjs';
const dist = path.resolve(import.meta.dirname, '..', 'dist');
const erros = [], html = {}, dados = {};
// Tipos reais de página. Toda página nova é tratada como de tema, com todas as exigências, até entrar aqui (e no build, em "tipo").
const TIPOS = { 'index.html': 'inicial', '404.html': 'erro', 'privacidade.html': 'institucional' }, tipoDe = f => TIPOS[f] ?? 'tema';
const semTriagem = f => /^(erro|institucional)$/.test(tipoDe(f)); // sem formulário, abertura comercial ou chamada para análise
// Endereços já divulgados: retirar uma página daqui exige criar antes o redirecionamento
const ROTAS = ['index', 'regularizacao-de-imoveis', 'usucapiao', 'adjudicacao-compulsoria', 'inventario', 'averbacao-de-construcao', 'retificacao-de-area', 'loteamento-irregular', 'imovel-rural', 'analise-de-compra', 'atuacao-em-cartorio', 'privacidade', '404'];
for (const f of fs.readdirSync(dist)) if (f.endsWith('.html')) html[f] = fs.readFileSync(path.join(dist, f), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
for (const f of Object.keys(html)) dados[f] = JSON.parse(fs.readFileSync(path.resolve(dist, '..', 'src', 'paginas', f), 'utf8').match(/^<!--pagina (.*)-->\n/)[1]);
const ids = Object.fromEntries(Object.entries(html).map(([f, h]) => [f, [...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])]));

for (const r of ROTAS) if (!html[r + '.html']) erros.push(`falta a página ${r}.html`);

for (const [f, h] of Object.entries(html)) {
  const exige = (nome, re) => { if (!re.test(h)) erros.push(`${f}: falta ${nome}`); };
  exige('title', /<title>[^<]{10,}<\/title>/);
  exige('description', /<meta name="description" content="[^"]{30,}"/);
  exige('viewport', /<meta name="viewport" content="width=device-width/);
  exige('advogado e OAB no rodapé', /<footer[\s\S]*Diego Justiniano da Silva[\s\S]*OAB\/SP nº(&nbsp;|\s)376\.601[\s\S]*<\/footer>/);
  exige('perfil do Google no rodapé', /<footer[\s\S]*>Perfil do escritório no Google<\/a>[\s\S]*<\/footer>/);
  exige('Instagram no rodapé', /<footer[\s\S]*https:\/\/www\.instagram\.com\/[\w.]+\/"[\s\S]*<\/footer>/);
  if (!semTriagem(f)) exige('OAB na abertura', /id="inicio"[\s\S]*?OAB\/SP nº(&nbsp;|\s)376\.601[\s\S]*?<\/section>/);
  exige('aviso do Provimento 205/2021 no rodapé', /<footer[\s\S]*Provimento nº 205\/2021[\s\S]*<\/footer>/);
  if (tipoDe(f) !== 'erro') exige('canonical', /<link rel="canonical" href="https:\/\/[^"]+"/);
  if (!semTriagem(f)) exige('formulário', /<form [^>]*data-lead/);
  exige('aviso de privacidade no rodapé', /<footer[\s\S]*href="\/privacidade"[^>]*>Aviso de privacidade<\/a>[\s\S]*<\/footer>/);
  if ((h.match(/<h1[\s>]/g) || []).length !== 1) erros.push(`${f}: deve ter um único h1`);
  const rep = ids[f].filter((x, i) => ids[f].indexOf(x) !== i); if (rep.length) erros.push(`${f}: id repetido ${rep}`);
  for (const m of h.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    const u = m[1];
    if (/^(https?:|tel:|data:|mailto:)/.test(u)) continue;
    const [cam, anc] = u.split('#');
    const alvo = cam === '' ? f : cam === '/' ? 'index.html' : cam.slice(1) + (path.extname(cam) ? '' : '.html');
    if (cam && !cam.startsWith('/')) erros.push(`${f}: endereço relativo ${u}`);
    else if (!fs.existsSync(path.join(dist, alvo))) erros.push(`${f}: destino inexistente ${u}`);
    else if (anc && ids[alvo] && !ids[alvo].includes(anc)) erros.push(`${f}: âncora inexistente ${u}`);
  }
}
// Recursos: srcset, símbolos de SVG, url() do CSS, endereços absolutos do próprio domínio e referências entre elementos
{
  const dominio = JSON.parse(fs.readFileSync(path.resolve(dist, '..', 'site.config.json'), 'utf8')).dominio.replace(/\/+$/, ''), host = new URL(dominio).host.replace(/^www\./, '');
  const idsSvg = {}, existe = u => fs.existsSync(path.join(dist, u)) && fs.statSync(path.join(dist, u)).isFile();
  for (const a of fs.readdirSync(path.join(dist, 'assets'))) if (a.endsWith('.svg')) idsSvg['/assets/' + a] = [...fs.readFileSync(path.join(dist, 'assets', a), 'utf8').matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  for (const [f, h] of Object.entries(html)) {
    const deve = (ok, msg) => { if (!ok) erros.push(`${f}: ${msg}`); };
    for (const m of h.matchAll(/\s(?:srcset|imagesrcset)="([^"]*)"/g)) for (const c of m[1].split(',')) {
      const [u, medida, ...resto] = c.trim().split(/\s+/);
      deve(u?.startsWith('/') && existe(u) && /^\d+(\.\d+)?[wx]$/.test(medida ?? '') && !resto.length, `srcset com recurso inexistente ou sem medida: "${c.trim()}"`);
    }
    for (const m of h.matchAll(/<use\b[^>]*?\shref="([^"]*)"/g)) {
      const [arq, id] = m[1].split('#');
      deve(id && (arq ? idsSvg[arq] : ids[f])?.includes(id), `símbolo de SVG inexistente ${m[1]}`);
    }
    for (const m of h.matchAll(/url\(\s*["']?([^"')]+)/g)) if (!m[1].startsWith('data:') && !m[1].startsWith('#')) deve(m[1].startsWith('/') && existe(m[1]), `url() do CSS inexistente ${m[1]}`);
    // Endereço absoluto do site, em links, metadados ou JSON-LD: mesmo domínio do site.config.json, rota sem .html e destino existente
    for (const m of h.matchAll(/(?:https?:)?\/\/[\w.-]+[^\s"'<>)]*/g)) {
      let u; try { u = new URL(m[0], 'https://x'); } catch { continue; }
      if (u.host.replace(/^www\./, '') !== host) continue;
      deve(m[0].startsWith(dominio), `endereço do próprio site fora de ${dominio}: ${m[0]}`);
      const alvo = u.pathname === '/' ? 'index.html' : path.extname(u.pathname) ? u.pathname.slice(1) : u.pathname.slice(1) + '.html', ancora = u.hash.slice(1);
      deve(existe(alvo) && !/\.html$/.test(u.pathname), `endereço absoluto sem página ou arquivo: ${m[0]}`);
      deve(!ancora || ids[alvo]?.includes(ancora), `endereço absoluto com âncora inexistente: ${m[0]}`);
    }
    for (const m of h.matchAll(/\s(for|aria-controls|aria-describedby|aria-labelledby|data-resposta)="([^"]*)"/g)) for (const id of m[2].split(/\s+/)) deve(ids[f].includes(id), `${m[1]} aponta para id inexistente "${id}"`);
    deve(tipoDe(f) === h.match(/<body [^>]*data-tipo="(\w+)"/)?.[1], `data-tipo diferente do tipo da página (${tipoDe(f)})`);
  }
}
// Fontes: nenhum exemplo, nem comentado, aponta para arquivo ausente; a saudação e o endereço do WhatsApp só nascem da primeira linha da página
{
  const src = path.resolve(dist, '..', 'src'), gerados = ['site.js', 'rastreamento.js'], nomesAssets = [...fs.readdirSync(path.join(src, 'assets')), ...gerados];
  for (const pasta of ['paginas', 'parciais']) for (const f of fs.readdirSync(path.join(src, pasta))) {
    const s = fs.readFileSync(path.join(src, pasta, f), 'utf8'), corpo = s.replace(/^<!--pagina .*-->\n/, '');
    for (const m of s.matchAll(/\/assets\/([\w.-]+)/g)) if (!nomesAssets.includes(m[1])) erros.push(`src/${pasta}/${f}: referência a arquivo ausente src/assets/${m[1]}`);
    if (/wa\.me\//.test(corpo)) erros.push(`src/${pasta}/${f}: use {{WA}} em vez de escrever o endereço do WhatsApp`);
    if (Object.values(dados).some(d => corpo.includes(d.saudacao))) erros.push(`src/${pasta}/${f}: saudação repetida fora da primeira linha da página (use {{SAUDACAO}})`);
  }
}
// Indexação: título e descrição únicos, endereço igual à rota, imagem social, JSON-LD, sitemap, robots e 404
{
  const dominio = JSON.parse(fs.readFileSync(path.resolve(dist, '..', 'site.config.json'), 'utf8')).dominio.replace(/\/+$/, ''), vistos = {}, indexaveis = [];
  for (const [f, h] of Object.entries(html)) {
    const deve = (ok, msg) => { if (!ok) erros.push(`${f}: ${msg}`); };
    const cabeca = h.match(/<head>[\s\S]*?<\/head>/)[0], url = dominio + (f === 'index.html' ? '/' : '/' + f.replace('.html', ''));
    const todos = re => [...cabeca.matchAll(re)].map(m => m[1]), og = p => todos(new RegExp(`<meta property="og:${p}" content="([^"]*)"`, 'g'));
    const titulo = todos(/<title>([^<]*)<\/title>/g), descricao = todos(/<meta name="description" content="([^"]*)"/g), canonical = todos(/<link rel="canonical" href="([^"]*)"/g);
    const noindex = /<meta name="robots" content="[^"]*noindex/.test(cabeca);
    deve(titulo.length === 1 && descricao.length === 1, 'deve ter um só title e uma só description');
    for (const v of [titulo[0], descricao[0]]) { deve(!vistos[v], `título ou descrição igual a ${vistos[v]}`); vistos[v] = f; }
    deve(!/Advocacia e Consultoria/.test(titulo[0]), 'marca extensa no title (use a curta; o nome completo fica em og:site_name e no JSON-LD)');
    let nivel = 0;
    for (const m of h.matchAll(/<h([1-6])[\s>]/g)) { deve(+m[1] <= nivel + 1, `título h${m[1]} logo depois de h${nivel}`); nivel = +m[1]; }
    for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) try { const d = JSON.parse(m[1]); deve(d['@context'] === 'https://schema.org' && d['@type'] && d.name && d.url === dominio + '/', 'JSON-LD incompleto'); } catch { deve(false, 'JSON-LD inválido'); }
    if (f === '404.html') { deve(noindex && !canonical.length, '404 deve ter noindex e não ter canonical'); continue; }
    if (!noindex) indexaveis.push(url);
    deve(canonical.length === 1 && canonical[0] === url && og('url').length === 1 && og('url')[0] === url, `canonical e og:url devem ser ${url}`);
    deve(og('title')[0] === titulo[0] && og('description')[0] === descricao[0], 'og:title e og:description diferentes do title e da description');
    const img = og('image')[0] ?? '';
    deve(img.startsWith(dominio + '/') && fs.existsSync(path.join(dist, img.slice(dominio.length))), `imagem social inexistente ${img}`);
    deve(/"@type": "LegalService"/.test(cabeca), 'falta o JSON-LD do escritório');
  }
  const mapa = [...fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]);
  if (mapa.slice().sort().join() !== indexaveis.sort().join()) erros.push('sitemap.xml: deve listar exatamente as páginas indexáveis');
  const robots = fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8');
  if (!robots.includes(`Sitemap: ${dominio}/sitemap.xml`) || /^Disallow:\s*\S/m.test(robots)) erros.push('robots.txt: sitemap ausente ou páginas bloqueadas (o noindex só funciona se a página puder ser lida)');
}
// Privacidade: link do WhatsApp só com a saudação da página; formulário sem envio nativo e sem nomes de campos no texto
for (const [f, h] of Object.entries(html)) {
  const { saudacao } = dados[f];
  const links = [...h.matchAll(/https:\/\/wa\.me\/[^"\s]*/g)].map(m => m[0]);
  if (!links.length) erros.push(`${f}: falta link do WhatsApp`);
  for (const u of links) if (!/^https:\/\/wa\.me\/55\d{10,11}\?text=/.test(u) || u.split('?text=')[1] !== encodeURIComponent(saudacao)) erros.push(`${f}: link do WhatsApp diferente da saudação aprovada`);
  const form = h.match(/<form [\s\S]*?<\/form>/)?.[0];
  if (!form) continue;
  if (!/^<form [^>]*method="dialog"/.test(form) || /^<form [^>]*\b(action|target)=/.test(form)) erros.push(`${f}: formulário com envio nativo`);
  if (/type="(submit|image|hidden)"|<button(?![^>]*type="button")/.test(form)) erros.push(`${f}: formulário com botão de envio ou campo oculto`);
  if (/<(input|textarea|select)(?![^>]*type="radio")[^>]*\sname=/.test(form)) erros.push(`${f}: campo com name, sujeito a envio nativo`);
  if (!/<textarea id="f-texto"[^>]*><\/textarea>/.test(form)) erros.push(`${f}: falta o resumo editável`);
}
// Contato sem barreiras e página utilizável sem JavaScript
const cfg = JSON.parse(fs.readFileSync(path.resolve(dist, '..', 'site.config.json'), 'utf8'));
const tel = 'tel:+55' + cfg.telefoneExibido.replace(/\D/g, '');
for (const [f, h] of Object.entries(html)) {
  const deve = (ok, msg) => { if (!ok) erros.push(`${f}: ${msg}`); };
  const rodape = h.match(/<footer[\s\S]*<\/footer>/)?.[0] ?? '';
  deve(rodape.includes(`>Ligar</strong><a`) && rodape.includes(`href="${tel}"`), 'rodapé sem "Ligar" com o telefone de voz');
  deve(/>WhatsApp<\/strong><a [^>]*href="https:\/\/wa\.me\//.test(rodape), 'rodapé sem link do WhatsApp');
  deve(!/<html[^>]*class="[^"]*\bjs\b/.test(h) && !/classList\.add\(["']js["']\)/.test(h), 'classe js aplicada antes de site.js');
  deve(/<a id="menu-link" href="#navegacao"/.test(h) && /<button id="menu-botao"[^>]*\shidden/.test(h), 'menu sem alternativa para falta de JavaScript');
  deve(/id="aviso-wa-texto" role="status"><\/p>/.test(h), 'falta o aviso do WhatsApp');
  deve(!/<button[^>]*faq-pergunta/.test(h), 'FAQ com botão antes de site.js');
  if (tipoDe(f) !== 'institucional') deve(/<nav class="contato-rapido" aria-label="Contato rápido">[\s\S]*?<div class="barra[\s\S]*?https:\/\/wa\.me\/[\s\S]*?<\/nav>/.test(h), 'falta a navegação "Contato rápido"');
  deve(!/overflow-x:\s*(hidden|clip)|overflow-x-(hidden|clip)/.test(h), 'overflow-x escondendo conteúdo cortado');
  deve(!/outline:3px solid #7BB638|text-\\?\[[\d.]+px\\?\]/.test(h), 'contorno de foco verde-claro ou texto em px, que não acompanha a fonte ampliada');
  // Comunicação jurídica (Provimento 205/2021): alegações já retiradas não voltam. Ver docs/revisao-comunicacao.md
  const vedada = h.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').match(/só é (realmente )?seu|só é dono|só se (transfere|comprova|completa)|desvaloriza|valorização|Anoreg|atarde\.com|3[05] ?% a 50|segurança jurídica|solução ideal|destravar|(resultado|sucesso|êxito) garantid|garantimos|o melhor advogado|os melhores|100% de/i);
  deve(!vedada, `alegação vedada: "${vedada?.[0]}"`);
  for (const c of ['trilho', 'anos']) if (new RegExp(`class="${c}[ "]`).test(h) && !h.includes(`.${c}{`)) erros.push(`${f}: usa .${c} sem o estilo`);
  deve(!h.includes('.trilho{') || /class="trilho"/.test(h), 'estilo da linha do tempo em página que não a utiliza');
  if (semTriagem(f)) continue;
  const direto = h.match(/<div id="contato-direto"[\s\S]*?<\/div>/)?.[0] ?? '', form = h.match(/<form [\s\S]*?<\/form>/)[0];
  deve(direto.includes('https://wa.me/') && direto.includes(tel), 'falta contato direto por WhatsApp e telefone');
  deve(/<details id="organizar"(?![^>]*\sopen)/.test(h) && /^<form [^>]*\shidden/.test(form), 'triagem deve ser recolhida e ativada por site.js');
  const aviso = form.indexOf('id="aviso-privacidade"'), campo = form.search(/<(input|textarea|select)\b/);
  deve(aviso > 0 && aviso < campo && form.slice(aviso, campo).includes('href="/privacidade"'), 'aviso de privacidade deve vir antes do primeiro campo');
  deve(!/\srequired\b/.test(form), 'triagem com campo obrigatório');
  deve(/id="f-telefone-bloco"[^>]*\shidden/.test(form), 'telefone alternativo deve começar oculto');
}
// Transparência: rastreadores inativos, nenhuma promessa de conformidade e política identificada como minuta até a aprovação
for (const [f, h] of Object.entries(html)) {
  if (/<(script|iframe|img)[^>]*\ssrc="(https?:)?\/\//.test(h) || /googletagmanager|google-analytics|connect\.facebook|\b(gtag|fbq)\(/.test(h)) erros.push(`${f}: rastreador ou recurso externo ativo (veja docs/matriz-privacidade.md)`);
  if (/(conformidade com|adequad[oa] à|de acordo com|cumpre) a? ?(LGPD|Lei Geral de Proteção)|100% segur|totalmente segur/i.test(h)) erros.push(`${f}: declaração de conformidade sem validação jurídica`);
}
const politica = html['privacidade.html'] ?? '', minuta = dados['privacidade.html']?.situacao !== 'aprovada';
if (!politica) erros.push('falta privacidade.html');
else if (minuta && !(/id="minuta"/.test(politica) && /name="robots" content="noindex"/.test(politica))) erros.push('privacidade.html: minuta sem o aviso visível ou sem noindex');
else if (!minuta && /data-pendente|id="minuta"|noindex/.test(politica)) erros.push('privacidade.html: versão final ainda tem itens a confirmar ou marcas de minuta');
// Medição: site.js não envia nada; rastreamento e newsletter ausentes por padrão e, se ligados, atrás da escolha
const recursos = Object.fromEntries(fs.readdirSync(path.join(dist, 'assets')).filter(f => f.endsWith('.js')).map(f => [f, fs.readFileSync(path.join(dist, 'assets', f), 'utf8')]));
const recurso = nome => recursos[Object.keys(recursos).find(f => f.startsWith(nome + '.'))], siteJs = recurso('site') ?? '', rastroJs = recurso('rastreamento');
const amb = lerAmbiente(path.resolve(dist, '..')), ligado = amb.midia || amb.newsletter;
if (/dataLayer|https?:\/\/(?!wa\.me|www\.instagram)[a-z]/.test(siteJs) || /\b(fetch|sendBeacon|XMLHttpRequest|WebSocket)\b/.test(siteJs)) erros.push('site.js: a medição própria não pode usar dataLayer nem enviar dados');
if (/formulario_whatsapp|clique_whatsapp/.test(siteJs + (rastroJs ?? ''))) erros.push('evento antigo ainda presente');
if (/generate_lead|qualify_lead|confirmad|['"`](Lead|Contact|Schedule|SubmitApplication)['"`]|ev=(Lead|Contact)/.test(siteJs)) erros.push('site.js não pode registrar lead ou contato confirmado');
if (!ligado !== !rastroJs) erros.push('rastreamento.js só pode existir em dist/ com rastreamento ou newsletter ligados');
if (ligado && minuta) erros.push('rastreamento ou newsletter ligados com o aviso de privacidade em minuta');
for (const [f, h] of Object.entries(html)) {
  if (!/<body data-pagina="[a-z0-9_-]+" data-tipo="(inicial|tema|institucional|erro)"/.test(h)) erros.push(`${f}: falta o identificador de página para a medição`);
  if (!amb.newsletter && /data-newsletter/.test(h)) erros.push(`${f}: cadastro de newsletter sem o recurso ligado`);
  if (!amb.midia) { if (/midia-/.test(h)) erros.push(`${f}: escolha de publicidade sem finalidade configurada`); continue; }
  const estilo = id => h.match(new RegExp(`<button id="${id}" type="button" class="([^"]*)"`))?.[1];
  if (!/<section id="midia-escolha"[^>]*\shidden/.test(h) || !estilo('midia-recusar') || estilo('midia-recusar') !== estilo('midia-aceitar')) erros.push(`${f}: aceitar e rejeitar devem existir com o mesmo destaque`);
  if (/id="midia-(analytics|marketing)"[^>]*\schecked/.test(h)) erros.push(`${f}: preferência opcional já marcada`);
  if (!/<footer[\s\S]*id="midia-gerir"[\s\S]*<\/footer>/.test(h)) erros.push(`${f}: falta a gestão da escolha no rodapé`);
}
// Nenhum identificador ou segredo escrito no código: só variáveis de ambiente
{
  const raiz = path.resolve(dist, '..'), arquivos = ['src', 'servidor', 'scripts'].flatMap(d => fs.readdirSync(path.join(raiz, d), { recursive: true }).map(f => path.join(d, f))).filter(f => /\.(ts|js|mjs|html|css)$/.test(f)).concat('site.config.json', 'wrangler.jsonc');
  for (const f of arquivos) if (/\b(GTM-[A-Z0-9]{5,}|G-[A-Z0-9]{8,}|AW-\d{6,}|EAA[A-Za-z0-9]{20,}|xkeysib-\w+|re_[A-Za-z0-9]{16,}|[0-9a-f]{32}-us\d+)\b/.test(fs.readFileSync(path.join(raiz, f), 'utf8'))) erros.push(`${f}: identificador ou segredo escrito no código`);
}
if (erros.length) { console.error('Verificação reprovada:\n- ' + erros.join('\n- ')); process.exit(1); }
console.log(`Verificação aprovada: ${Object.keys(html).length} páginas, links, âncoras, metatags, formulários e rodapé OAB.`);
if (minuta) console.log('Atenção: o aviso de privacidade é uma MINUTA. Veja docs/pendencias-privacidade.md antes de publicar a versão final.');
