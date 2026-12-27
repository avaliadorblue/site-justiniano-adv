// Confere o conteúdo de dist/ e interrompe o build se algo estiver faltando
import fs from 'node:fs';
import path from 'node:path';
import { lerLocal } from './local.mjs';
import { lerPolitica, linhaRevisao, RESIDUO } from './politica.mjs';
import { destinosCsp, fornecedoresNa, lerAnuncios } from './anuncios.mjs';
const dist = path.resolve(import.meta.dirname, '..', 'dist');
const cfg = JSON.parse(fs.readFileSync(path.resolve(dist, '..', 'site.config.json'), 'utf8')), local = lerLocal(cfg, (process.env.WHATSAPP_NUMERO || cfg.whatsapp).replace(/\D/g, '')); // mesmo número do build
const erros = [], html = {}, dados = {}, ads = lerAnuncios(JSON.parse(fs.readFileSync(path.resolve(dist, '..', 'site.config.json'), 'utf8')));
// Tipos reais de página. Toda página nova é tratada como de tema, com todas as exigências, até entrar aqui (e no build, em "tipo").
const TIPOS = { 'index.html': 'inicial', '404.html': 'erro', 'privacidade.html': 'institucional' }, tipoDe = f => TIPOS[f] ?? 'tema';
const deServico = f => /^(inicial|tema)$/.test(tipoDe(f)); // abertura com OAB, FAQ e mensagem sugerida. A 404 tem só o contato; a privacidade, nenhum bloco comercial
// Endereços já divulgados: retirar uma página daqui exige criar antes o redirecionamento
const ROTAS = ['index', 'regularizacao-de-imoveis', 'usucapiao', 'adjudicacao-compulsoria', 'inventario', 'averbacao-de-construcao', 'retificacao-de-area', 'loteamento-irregular', 'imovel-rural', 'analise-de-compra', 'atuacao-em-cartorio', 'privacidade', '404'];
for (const f of fs.readdirSync(dist)) if (f.endsWith('.html')) html[f] = fs.readFileSync(path.join(dist, f), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
for (const f of Object.keys(html)) try { dados[f] = JSON.parse(fs.readFileSync(path.resolve(dist, '..', 'src', 'paginas', f), 'utf8').match(/^<!--pagina (.*)-->\r?\n/)?.[1]); } catch { dados[f] = {}; erros.push(`${f}: primeira linha do fonte sem <!--pagina {...}--> válido`); }
// JSON-LD de cada página. Um @id é identificador, não âncora: só vale se algum nó do site o declara
const ld = Object.fromEntries(Object.entries(html).map(([f, h]) => [f, [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => {
  if (m[1].includes('<')) erros.push(`${f}: "<" sem escape no JSON-LD`);
  try { return JSON.parse(m[1]); } catch { erros.push(`${f}: JSON-LD inválido`); return {}; }
})]));
const nos = d => !d || typeof d !== 'object' ? [] : [...(d['@type'] ? [d] : []), ...Object.values(d).flatMap(nos)], idsLd = new Set(Object.values(ld).flat().flatMap(nos).map(n => n['@id']).filter(Boolean));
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
  if (deServico(f)) exige('OAB na abertura', /id="inicio"[\s\S]*?OAB\/SP nº(&nbsp;|\s)376\.601[\s\S]*?<\/section>/);
  exige('aviso do Provimento 205/2021 no rodapé', /<footer[\s\S]*Provimento nº 205\/2021[\s\S]*<\/footer>/);
  if (tipoDe(f) !== 'erro') exige('canonical', /<link rel="canonical" href="https:\/\/[^"]+"/);
  exige('link de privacidade no rodapé', /<footer[\s\S]*href="\/privacidade"[^>]*>Privacidade<\/a>[\s\S]*<\/footer>/);
  if ((h.match(/<h1[\s>]/g) || []).length !== 1) erros.push(`${f}: deve ter um único h1`);
  const rep = ids[f].filter((x, i) => ids[f].indexOf(x) !== i); if (rep.length) erros.push(`${f}: id repetido ${rep}`);
  for (const m of h.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    const u = m[1];
    if (u === '' || u === '#') { erros.push(`${f}: href ou src vazio ou só com "#"`); continue; }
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
      deve(!ancora || ids[alvo]?.includes(ancora) || idsLd.has(m[0]), `endereço absoluto com âncora inexistente: ${m[0]}`);
    }
    for (const m of h.matchAll(/\s(for|aria-controls|aria-describedby|aria-labelledby|data-resposta)="([^"]*)"/g)) for (const id of m[2].split(/\s+/)) deve(ids[f].includes(id), `${m[1]} aponta para id inexistente "${id}"`);
    // Todo campo tem nome: label ligado pelo id, label em volta ou aria-label
    for (const m of h.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
      const id = m[2].match(/\sid="([^"]+)"/)?.[1], antes = h.slice(0, m.index);
      deve(/type="hidden"|\saria-label(ledby)?="[^"]+"/.test(m[2]) || (id && h.includes(`<label for="${id}"`)) || antes.lastIndexOf('<label') > antes.lastIndexOf('</label>'), `campo sem label: ${m[0].slice(0, 80)}`);
    }
    // Marcadores do build: "}}" sozinho é normal em CSS e JSON, "{{" nunca
    deve(!h.includes('{{') && !h.replace(/<(style|script)\b[\s\S]*?<\/\1>/g, '').includes('}}'), 'marcador residual do build');
    deve(tipoDe(f) === h.match(/<body [^>]*data-tipo="(\w+)"/)?.[1], `data-tipo diferente do tipo da página (${tipoDe(f)})`);
  }
}
// Fontes: nenhum exemplo, nem comentado, aponta para arquivo ausente; o endereço do WhatsApp só nasce do build
{
  const src = path.resolve(dist, '..', 'src'), gerados = ['site.js', 'medicao.js'], nomesAssets = [...fs.readdirSync(path.join(src, 'assets')), ...gerados];
  for (const pasta of ['paginas', 'parciais']) for (const f of fs.readdirSync(path.join(src, pasta))) {
    const s = fs.readFileSync(path.join(src, pasta, f), 'utf8'), corpo = s.replace(/^<!--pagina .*-->\r?\n/, '');
    for (const m of s.matchAll(/\/assets\/([\w.-]+)/g)) if (!nomesAssets.includes(m[1])) erros.push(`src/${pasta}/${f}: referência a arquivo ausente src/assets/${m[1]}`);
    if (/wa\.me\//.test(corpo)) erros.push(`src/${pasta}/${f}: use {{WA}} em vez de escrever o endereço do WhatsApp`);
    if (corpo.includes('{{WA}}') && !['aviso-contato.html', 'aviso-whatsapp.html'].includes(f)) erros.push(`src/${pasta}/${f}: link direto do WhatsApp fora do aviso (use {{CONTATO}})`);
  }
}
// Indexação: título e descrição únicos, endereço igual à rota, imagem social, JSON-LD, sitemap, robots e 404
{
  const { dominio: d0, perfilGoogle } = JSON.parse(fs.readFileSync(path.resolve(dist, '..', 'site.config.json'), 'utf8')), dominio = d0.replace(/\/+$/, ''), vistos = {}, indexaveis = [];
  for (const [f, h] of Object.entries(html)) {
    const deve = (ok, msg) => { if (!ok) erros.push(`${f}: ${msg}`); };
    const cabeca = h.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? '', url = dominio + (f === 'index.html' ? '/' : '/' + f.replace('.html', ''));
    const todos = re => [...cabeca.matchAll(re)].map(m => m[1]), og = p => todos(new RegExp(`<meta property="og:${p}" content="([^"]*)"`, 'g'));
    const titulo = todos(/<title>([^<]*)<\/title>/g), descricao = todos(/<meta name="description" content="([^"]*)"/g), canonical = todos(/<link rel="canonical" href="([^"]*)"/g);
    const noindex = /<meta name="robots" content="[^"]*noindex/.test(cabeca);
    deve(titulo.length === 1 && descricao.length === 1, 'deve ter um só title e uma só description');
    if (!titulo.length || !descricao.length) continue;
    deve(descricao[0].length <= 160, `description com ${descricao[0].length} caracteres (até 160)`);
    for (const v of [titulo[0], descricao[0]]) { deve(!vistos[v], `título ou descrição igual a ${vistos[v]}`); vistos[v] = f; }
    deve(f === 'privacidade.html' || !/Advocacia e Consultoria/.test(titulo[0]), 'marca extensa no title (use a curta; o nome completo fica em og:site_name e no JSON-LD)');
    let nivel = 0;
    for (const m of h.matchAll(/<h([1-6])[\s>]/g)) { deve(+m[1] <= nivel + 1, `título h${m[1]} logo depois de h${nivel}`); nivel = +m[1]; }
    deve(titulo[0].length <= 60, `title com ${titulo[0].length} caracteres (até 60, com a marca curta)`);
    // Dados estruturados: um escritório e um advogado, com os mesmos @id em todo o site; serviço e trilha só nas páginas de tema
    const blocos = ld[f], todosNos = blocos.flatMap(nos), dos = t => todosNos.filter(n => n['@type'] === t), esc = dos('LegalService')[0], adv = esc?.employee;
    deve(blocos.every(d => d['@context'] === 'https://schema.org') && !todosNos.some(n => /^(LocalBusiness|Attorney)$/.test(n['@type'])), 'JSON-LD com contexto errado, LocalBusiness duplicado ou Attorney');
    if (f !== '404.html') {
      deve(dos('LegalService').length === 1 && esc['@id'] === dominio + '/#escritorio' && esc.url === dominio + '/' && esc.name && esc.telephone && esc.address?.streetAddress && esc.areaServed, 'falta o JSON-LD do escritório, ou ele está incompleto');
      deve(dos('Person').length === 1 && adv?.['@type'] === 'Person' && adv['@id'] === dominio + '/#advogado' && adv.name === 'Diego Justiniano da Silva', 'advogado deve ser um Person com @id dentro de employee');
      deve(esc?.sameAs?.includes(perfilGoogle.replace(/&amp;/g, '&')), 'perfil do Google no JSON-LD diferente do endereço original');
    }
    const servico = dos('Service'), trilha = dos('BreadcrumbList');
    if (tipoDe(f) === 'tema') {
      const itens = trilha[0]?.itemListElement ?? [], tema = dados[f].tema, visivel = h.match(/<main[\s\S]*?<h1/)?.[0].match(/<nav aria-label="Caminho"[^>]*><a [^>]*href="\/">Início<\/a> \/ <span aria-current="page">([^<]*)<\/span><\/nav>/)?.[1];
      deve(servico.length === 1 && servico[0]['@id'] === url + '#servico' && servico[0].name === tema && servico[0].url === url && servico[0].provider?.['@id'] === dominio + '/#escritorio', 'JSON-LD do serviço ausente ou diferente da página');
      deve(trilha.length === 1 && itens.length === 2 && itens.every((x, i) => x.position === i + 1) && itens[0].item === dominio + '/' && itens[1].item === url && itens[1].name === tema, 'BreadcrumbList ausente ou diferente da página');
      deve(visivel?.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&') === tema, 'trilha visível ausente antes do título ou diferente do JSON-LD');
    } else deve(!servico.length && !trilha.length && !h.includes('aria-label="Caminho"'), 'serviço ou trilha fora de uma página de tema');
    if (f === '404.html') { deve(noindex && !canonical.length, '404 deve ter noindex e não ter canonical'); continue; }
    if (!noindex) indexaveis.push(url);
    deve(canonical.length === 1 && canonical[0] === url && og('url').length === 1 && og('url')[0] === url, `canonical e og:url devem ser ${url}`);
    deve(og('title')[0] === titulo[0] && og('description')[0] === descricao[0], 'og:title e og:description diferentes do title e da description');
    const img = og('image')[0] ?? '';
    deve(img.startsWith(dominio + '/') && fs.existsSync(path.join(dist, img.slice(dominio.length))), `imagem social inexistente ${img}`);
  }
  const mapa = [...fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]);
  if (mapa.slice().sort().join() !== indexaveis.sort().join()) erros.push('sitemap.xml: deve listar exatamente as páginas indexáveis');
  const robots = fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8');
  if (!robots.includes(`Sitemap: ${dominio}/sitemap.xml`) || /^Disallow:\s*\S/m.test(robots)) erros.push('robots.txt: sitemap ausente ou páginas bloqueadas (o noindex só funciona se a página puder ser lida)');
}
// Tamanho: folga pequena sobre o atual, para um arquivo pesado não entrar sem decisão. Medições em docs/desempenho.md
{
  const kB = { '.html': 100, '.js': 60, '.woff2': 45, '.webp': 90, '.svg': 40, '.jpg': 100, '.png': 100 };
  for (const f of fs.readdirSync(dist, { recursive: true })) {
    const max = /^assets[\\/]site\./.test(f) ? 8 : kB[path.extname(f)], tam = fs.statSync(path.join(dist, f)).size / 1000;
    if (max && tam > max) erros.push(`${f}: ${tam.toFixed(0)} kB, acima do limite de ${max} kB`);
  }
  const lic = fs.existsSync(path.join(dist, 'licencas.txt')) ? fs.readFileSync(path.join(dist, 'licencas.txt'), 'utf8') : '';
  if (!['Cormorant Project Authors', 'Montserrat Project Authors', 'SIL OPEN FONT LICENSE Version 1.1', 'PERMISSION & CONDITIONS'].every(t => lic.includes(t))) erros.push('licencas.txt: a licença das fontes precisa acompanhar os arquivos');
}
const decodificar = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
// WhatsApp: link neutro, só com o número, sempre junto do aviso. Mensagem sugerida em campo local, sem formulário nem nome
for (const [f, h] of Object.entries(html)) {
  const deve = (ok, msg) => { if (!ok) erros.push(`${f}: ${msg}`); };
  const links = [...h.matchAll(/<a [^>]*href="([^"]*(?:wa\.me|whatsapp\.com\/send)[^"]*)"[^>]*>/g)];
  for (const [a, u] of links) {
    deve(u === local.WA && /^https:\/\/wa\.me\/55\d{10,11}$/.test(u), `link do WhatsApp com texto ou parâmetro, ou com outro número: ${u}`);
    deve(/target="_blank" rel="noopener noreferrer" aria-describedby="aviso-contato"/.test(a), 'link do WhatsApp sem noreferrer ou sem ligação com o aviso');
  }
  for (const m of h.matchAll(/<a [^>]*>((?!<\/a>)[\s\S])*?<a /g)) deve(false, `link dentro de link: ${m[0].slice(0, 80)}`);
  deve(!/<form\b/.test(h) && !/<(input|textarea|select)[^>]*\sname=/.test(h), 'formulário ou campo com name');
  deve(![...h.matchAll(/<script([^>]*)>/g)].some(([, a]) => !/\ssrc="\/assets\//.test(a) && !/type="application\/(ld\+)?json"/.test(a)) && !/<[^>]+\son[a-z]+="/.test(h), 'script escrito na página, que a CSP bloqueia');
  if (tipoDe(f) === 'institucional') { deve(!links.length && h.includes('href="/#contato-direto"'), 'deve levar ao aviso de contato da página inicial'); continue; }
  const bloco = h.match(/<div id="contato-direto"[\s\S]*?<\/div>\s*<\/div>/)?.[0] ?? '', aviso = bloco.match(/<p id="aviso-contato"[\s\S]*?<\/p>/)?.[0] ?? '';
  deve(/serviço externo/.test(aviso) && /não inclui seu texto no link/.test(aviso) && /dados sensíveis/.test(aviso) && /href="\/privacidade"/.test(aviso), 'falta o aviso de contato com o link de privacidade');
  deve(bloco.indexOf('wa.me/') > bloco.indexOf('</p>') && /href="tel:/.test(bloco), 'aviso deve vir antes do WhatsApp e da ligação');
  deve(links.length === 2 && links.every(([a]) => bloco.includes(a) || h.match(/<section id="aviso-wa"[\s\S]*?<\/section>/)?.[0].includes(a)), 'link direto do WhatsApp longe do aviso');
  if (!deServico(f)) continue;
  const campos = [...h.matchAll(/<textarea id="rascunho" rows="6" maxlength="600" autocomplete="off" aria-describedby="rascunho-ajuda"[^>]*>([^<]*)<\/textarea>/g)].map(m => decodificar(m[1]));
  deve(campos.length === 1 && (h.match(/<textarea/g) ?? []).length === 1 && campos[0] === cfg.mensagemWhatsApp, 'a mensagem inicial deve aparecer uma vez, igual a "mensagemWhatsApp"');
  deve(/<label for="rascunho"/.test(h) && /<p role="status" id="estado"[^>]*><\/p>/.test(h) && /<p id="rascunho-ajuda"[^>]*>[^<]*área de transferência do seu dispositivo/.test(h), 'mensagem sugerida sem rótulo, sem a explicação da cópia ou sem a região de avisos');
  deve(['copiar', 'restaurar'].every(b => new RegExp(`<button type="button" id="${b}" hidden`).test(h)), 'botões da mensagem ausentes ou visíveis antes de site.js');
  deve(!/<(textarea|input)[^>]*\s(placeholder|required)\b/.test(h), 'campo com placeholder ou obrigatório');
}
// Cabeçalhos: a CSP publicada bloqueia scripts, conexões e formulários de fora. Só o rastreamento aprovado acrescenta domínios
{
  const cabecalhos = fs.readFileSync(path.join(dist, '_headers'), 'utf8'), regras = {};
  let rota = ''; for (const l of cabecalhos.split('\n')) if (/^\S/.test(l)) { rota = l.trim(); regras[rota] = regras[rota] ?? {}; } else if (l.trim()) { const [n, v] = l.trim().split(/:\s(.*)/); regras[rota][n] = v ?? ''; }
  const ler = csp => Object.fromEntries((csp ?? '').split(';').map(x => x.trim().split(/ (.*)/))), BASE = { 'default-src': "'self'", 'script-src': "'self'", 'style-src': "'self' 'unsafe-inline'", 'img-src': "'self' data:", 'font-src': "'self'", 'connect-src': "'self'", 'frame-src': 'https://www.google.com', 'object-src': "'none'", 'base-uri': "'none'", 'frame-ancestors': "'self'", 'form-action': "'none'" };
  const confere = (r, extra = {}) => {
    const d = ler(regras[r]?.['Content-Security-Policy']);
    for (const [k, v] of Object.entries(BASE)) { const certo = [v, ...(extra[k] ?? [])].join(' '); if (d[k] !== certo) erros.push(`_headers ${r}: ${k} deve ser ${certo}`); }
    for (const k of Object.keys(d)) if (!BASE[k]) erros.push(`_headers ${r}: diretiva não prevista ${k}`);
  };
  const destinosNa = p => Object.values(destinosCsp(fornecedoresNa(ads, tipoDe(p + '.html')))).flat();
  confere('/*');
  for (const [r, v] of Object.entries(regras)) if (r !== '/*' && v['Content-Security-Policy'] !== undefined) {
    const p = r.startsWith(`https://${ads.host}/`) ? r.slice(`https://${ads.host}/`.length) || 'index' : '';
    if (!ads.ativo || !html[p + '.html'] || !destinosNa(p).length) erros.push(`_headers: ${r} não pode ter política própria`);
    else if (!('! Content-Security-Policy' in v)) erros.push(`_headers ${r}: falta retirar a política geral antes da própria`);
    else confere(r, destinosCsp(fornecedoresNa(ads, tipoDe(p + '.html'))));
  }
}
// Contato sem barreiras e página utilizável sem JavaScript
const tel = 'tel:+55' + cfg.telefoneExibido.replace(/\D/g, '');
for (const [f, h] of Object.entries(html)) {
  const deve = (ok, msg) => { if (!ok) erros.push(`${f}: ${msg}`); };
  const rodape = h.match(/<footer[\s\S]*<\/footer>/)?.[0] ?? '';
  deve(rodape.includes(`>Ligar</strong><a`) && rodape.includes(`href="${tel}"`), 'rodapé sem "Ligar" com o telefone de voz');
  deve(/>WhatsApp<\/strong><a [^>]*href="\/?#contato-direto"/.test(rodape), 'rodapé sem acesso ao WhatsApp');
  deve(!/<html[^>]*class="[^"]*\bjs\b/.test(h) && !/classList\.add\(["']js["']\)/.test(h), 'classe js aplicada antes de site.js');
  deve(/<details id="menu-reserva"[\s\S]*?<nav [^>]*>(<a [\s\S]*?<\/a>){4,}<\/nav><\/details>/.test(h.replace(/>\s+</g, '><')) && h.includes('.js #menu-reserva{display:none}') && /<button id="menu-botao"[^>]*\shidden/.test(h), 'menu sem alternativa para falta de JavaScript');
  if (tipoDe(f) !== 'institucional') deve(/id="aviso-wa-texto" role="status"><\/p>/.test(h), 'falta o aviso do WhatsApp');
  deve(!/<button[^>]*faq-pergunta/.test(h), 'FAQ com botão antes de site.js');
  if (tipoDe(f) !== 'institucional') deve(/<nav class="contato-rapido" aria-label="Contato rápido">[\s\S]*?<div class="barra[\s\S]*?href="tel:[\s\S]*?href="#contato-direto"[\s\S]*?<\/nav>/.test(h), 'falta a navegação "Contato rápido"');
  deve(!/overflow-x:\s*(hidden|clip)|overflow-x-(hidden|clip)/.test(h), 'overflow-x escondendo conteúdo cortado');
  deve(!/outline:3px solid #7BB638|text-\\?\[[\d.]+px\\?\]/.test(h), 'contorno de foco verde-claro ou texto em px, que não acompanha a fonte ampliada');
  // Comunicação jurídica (Provimento 205/2021): alegações já retiradas não voltam. Ver docs/revisao-comunicacao.md
  const vedada = h.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').match(/só é (realmente )?seu|só é dono|só se (transfere|comprova|completa)|desvaloriza|valorização|Anoreg|atarde\.com|3[05] ?% a 50|segurança jurídica|solução ideal|destravar|(resultado|sucesso|êxito) garantid|garantimos|o melhor advogado|os melhores|100% de/i);
  deve(!vedada, `alegação vedada: "${vedada?.[0]}"`);
  for (const c of ['trilho', 'anos']) if (new RegExp(`class="${c}[ "]`).test(h) && !h.includes(`.${c}{`)) erros.push(`${f}: usa .${c} sem o estilo`);
  deve(!h.includes('.anos{') || /class="anos[ "]/.test(h), 'estilo das barras de prazo em página que não as utiliza');
  deve(!h.includes('.trilho{') || /class="trilho"/.test(h), 'estilo da linha do tempo em página que não a utiliza');
}
// Endereço, horário e dados estruturados iguais em todo o site, e avaliação só por convite, sem nota nem depoimento
for (const [f, h] of Object.entries(html)) {
  const rodape = h.match(/<footer[\s\S]*<\/footer>/)?.[0] ?? '';
  if (![local.LOGRADOURO, local.BAIRRO, local.CEP, local.HORARIO].every(x => rodape.includes(x))) erros.push(`${f}: rodapé sem endereço ou horário completos`);
  if (/Avenida Prudente|13\.309/.test(h)) erros.push(`${f}: endereço escrito de outra forma`);
  if (/aggregateRating|"Review"|ratingValue/.test(h)) erros.push(`${f}: nota ou depoimento nos dados estruturados`);
}
// Transparência: rastreadores inativos, nenhuma promessa de conformidade e política identificada como minuta até a aprovação
for (const [f, h] of Object.entries(html)) {
  if (/<iframe/i.test(h)) erros.push(`${f}: quadro no HTML. O mapa só pode ser criado por site.js, depois do clique`);
  const mapas = [...h.matchAll(/data-mapa="([^"]*)"/g)].map(m => m[1]);
  if (mapas.length !== 1) erros.push(`${f}: o mapa deve aparecer uma vez em cada página`);
  const vezes = t => h.split(t).length - 1, convite = h.match(/<div id="avaliacoes">[\s\S]*?<\/div>/)?.[0] ?? '';
  if (vezes('writereview') !== 1 || !convite.includes(`href="${local.AVALIAR}" target="_blank" rel="noopener noreferrer"`) || !convite.includes('A avaliação é opcional e pública. Evite citar dados pessoais, documentos ou detalhes do seu caso.')) erros.push(`${f}: o convite para avaliar deve aparecer uma vez, com o destino configurado e a ressalva`);
  if ([local.ROTA_GOOGLE, local.ROTA_WAZE].some(u => vezes(`href="${u}"`) !== 1)) erros.push(`${f}: cada rota deve aparecer uma vez`);
  if (!/<footer[\s\S]*<\/address>[\s\S]*data-mapa=[\s\S]*<\/footer>/.test(h)) erros.push(`${f}: mapa fora do rodapé`);
  if (mapas.some(m => m !== local.MAPA)) erros.push(`${f}: mapa diferente do configurado`);
  if (mapas.length && !/data-mapa="[^>]*>\s*<div[^>]*>\s*<p id="mapa-aviso">Ao exibir o mapa, seu navegador se conecta ao Google, que recebe dados técnicos do acesso e pode usar cookies\.[\s\S]*?<\/p>\s*<button type="button" hidden aria-describedby="mapa-aviso"[^>]*>Exibir mapa do Google<\/button>/.test(h)) erros.push(`${f}: o aviso deve vir antes do botão do mapa, e o botão deve começar oculto`);
  if (/<(script|iframe|img)[^>]*\ssrc="(https?:)?\/\//.test(h) || /googletagmanager|google-analytics|connect\.facebook|\b(gtag|fbq)\(/.test(h)) erros.push(`${f}: rastreador ou recurso externo ativo (veja docs/matriz-privacidade.md)`);
  if (/(conformidade com|adequad[oa] à|de acordo com|cumpre) a? ?(LGPD|Lei Geral de Proteção)|100% segur|totalmente segur/i.test(h)) erros.push(`${f}: declaração de conformidade sem validação jurídica`);
}
const politica = html['privacidade.html'] ?? '';
let aviso = { aprovada: false, versao: '' }; try { aviso = lerPolitica(dados['privacidade.html']); } catch (e) { erros.push(e.message); }
const minuta = !aviso.aprovada, residuo = aviso.aprovada && politica.replace(/<style>[\s\S]*?<\/style>/g, '').match(RESIDUO);
if (!politica) erros.push('falta privacidade.html');
else if (minuta && !(/id="minuta"/.test(politica) && /name="robots" content="noindex"/.test(politica))) erros.push('privacidade.html: minuta sem o aviso visível ou sem noindex');
else if (residuo) erros.push(`privacidade.html: versão final ainda tem marcas de minuta: "${residuo[0]}"`);
if (!politica.match(/<section id="versao"[\s\S]*?<\/section>/)?.[0].includes(aviso.versao)) erros.push('privacidade.html: "Versão deste aviso" diferente da situação registrada na primeira linha');
for (const [f, h] of Object.entries(html)) if (/data-pendente|a confirmar|\bXX+\b|preencher/i.test(h)) erros.push(`${f}: campo pendente publicado (registre em docs/pendencias-privacidade.md)`);
// Atos citados: só fontes oficiais. Revisor e data só entram depois da revisão registrada em docs/revisao-juridica.md
for (const [f, h] of Object.entries(html)) {
  for (const m of h.matchAll(/<a [^>]*href="(https?:\/\/[^"]+)"[^>]*>/g)) {
    const { host, protocol } = new URL(m[1]);
    if (m[1].startsWith(cfg.dominio.replace(/\/+$/, '') + '/')) continue;
    if (protocol !== 'https:' || !/(^|\.)(jus|leg|gov)\.br$|^(wa\.me|share\.google|maps\.app\.goo\.gl|g\.page|g\.co|(www|maps|policies)\.google\.com|google\.com|search\.google\.com|waze\.com|www\.(instagram|whatsapp|cloudflare)\.com)$/.test(host)) erros.push(`${f}: link externo que não é fonte oficial nem serviço declarado: ${m[1]}`);
    if (!/target="_blank" rel="noopener/.test(m[0])) erros.push(`${f}: link externo sem noopener: ${m[1]}`);
  }
  if (tipoDe(f) === 'tema' && !/<h3[^>]*>Fontes oficiais citadas<\/h3><ul[^>]*><li><a /.test(h)) erros.push(`${f}: falta a lista de fontes oficiais`);
  let linha = ''; try { linha = linhaRevisao(dados[f], f); } catch (e) { erros.push(e.message); }
  if (linha) { // revisão registrada: a página mostra a mesma linha, e REVISAO-EDITORIAL.md comprova data e revisor
    const { data, revisor } = dados[f].revisao, caderno = path.resolve(dist, '..', 'REVISAO-EDITORIAL.md');
    const registro = fs.existsSync(caderno) && fs.readFileSync(caderno, 'utf8').split('\n').some(l => l.startsWith(`| [/${f.replace('.html', '')}](`) && l.includes(data) && l.includes(revisor));
    if (!h.includes(linha)) erros.push(`${f}: linha de revisão diferente da registrada na primeira linha`);
    if (!registro) erros.push(`${f}: revisão sem registro em REVISAO-EDITORIAL.md, com a mesma data e o mesmo revisor`);
  }
  if (/reviewedBy|dateModified|(texto|conteúdo|página|juridicamente) revisad|revisão jurídica (em|por|:)/i.test(linha ? h.replace(linha, '') : h)) erros.push(`${f}: revisor ou data de revisão sem confirmação`);
}
// Medição: site.js não envia nada. Anúncios ausentes por padrão e, se ligados, atrás da escolha por fornecedor
const recursos = Object.fromEntries(fs.readdirSync(path.join(dist, 'assets')).filter(f => f.endsWith('.js')).map(f => [f, fs.readFileSync(path.join(dist, 'assets', f), 'utf8')]));
const recurso = nome => recursos[Object.keys(recursos).find(f => f.startsWith(nome + '.'))], siteJs = recurso('site') ?? '', medicaoJs = recurso('medicao');
if (/dataLayer|https?:\/\/(?!wa\.me)[a-z]/.test(siteJs) || /\b(fetch|sendBeacon|XMLHttpRequest|WebSocket)\b/.test(siteJs)) erros.push('site.js: não pode usar dataLayer nem enviar dados');
if (/formulario_|clique_whatsapp|triagem_aberta|area_juridica|resumo_copiado|site:medicao|window\.open/.test(siteJs + (medicaoJs ?? ''))) erros.push('evento ou código antigo ainda presente');
if (/generate_lead|qualify_lead|confirmad|agendad|['"`](Lead|Schedule|SubmitApplication|Purchase)['"`]|ev=(Lead|Contact)|\bvalue:|currency/.test(siteJs + (medicaoJs ?? ''))) erros.push('a medição não pode registrar lead, agendamento, contato confirmado ou valor');
if (Object.keys(recursos).some(f => !/^(site|medicao)\./.test(f))) erros.push('JavaScript não previsto em dist/assets');
if (!ads.ativo !== !medicaoJs) erros.push('medicao.js só pode existir em dist/ com anúncios ligados');
if (ads.ativo && minuta) erros.push('anúncios ligados com o aviso de privacidade em minuta');
for (const [f, h] of Object.entries(html)) {
  if (!/<body data-pagina="[a-z0-9_-]+" data-tipo="(inicial|tema|institucional|erro)"/.test(h)) erros.push(`${f}: falta o identificador do tipo de página`);
  if (/<noscript|rel="(preconnect|dns-prefetch)"/.test(h)) erros.push(`${f}: noscript ou conexão antecipada, que contornam a escolha do visitante`);
  if (!ads.ativo) { if (/id="consentimento|medicao-config|assets\/medicao\./.test(h)) erros.push(`${f}: painel ou configuração de anúncios com anúncios desligados`); continue; }
  const cfgPag = JSON.parse(h.match(/<script id="medicao-config" type="application\/json">([\s\S]*?)<\/script>/)?.[1] ?? 'null');
  const aqui = fornecedoresNa(ads, tipoDe(f));
  if (!cfgPag || cfgPag.aqui?.google !== !!aqui.google || cfgPag.aqui?.meta !== !!aqui.meta) erros.push(`${f}: configuração de medição ausente ou fornecedor em página errada`);
  if (ads.meta && !/<section id="consentimento"[\s\S]*?A Meta só é usada na página inicial[\s\S]*?id="consentimento-aceitar"/.test(h)) erros.push(`${f}: o painel precisa dizer, antes do aceite, onde a Meta é usada`);
  const estilo = id => h.match(new RegExp(`<button id="consentimento-${id}" type="button"[^>]* class="([^"]*)"`))?.[1];
  if (!/<section id="consentimento"[^>]*\shidden/.test(h) || !estilo('aceitar') || ['recusar', 'salvar'].some(b => estilo(b) !== estilo('aceitar'))) erros.push(`${f}: Aceitar, Recusar e Salvar devem existir com o mesmo destaque`);
  if (/id="consentimento-(google|meta)"[^>]*\schecked/.test(h)) erros.push(`${f}: autorização já marcada`);
  if (!/<footer[\s\S]*id="consentimento-rever"[\s\S]*<\/footer>/.test(h)) erros.push(`${f}: falta "Rever preferências" no rodapé`);
}
// Nenhum identificador ou segredo escrito no código. Os IDs públicos ficam em site.config.json, que também não pode ter segredos
{
  const raiz = path.resolve(dist, '..'), arquivos = ['src', 'scripts'].flatMap(d => fs.readdirSync(path.join(raiz, d), { recursive: true }).map(f => path.join(d, f))).filter(f => /\.(ts|js|mjs|html|css)$/.test(f)).concat('wrangler.jsonc');
  for (const f of arquivos) if (/\b(GTM-[A-Z0-9]{5,}|G-[A-Z0-9]{8,}|AW-\d{6,}|EAA[A-Za-z0-9]{20,}|xkeysib-\w+|re_[A-Za-z0-9]{16,}|[0-9a-f]{32}-us\d+)\b/.test(fs.readFileSync(path.join(raiz, f), 'utf8'))) erros.push(`${f}: identificador ou segredo escrito no código`);
}
if (/EAA[A-Za-z0-9]{20,}|"[^"]*(token|secret|senha|chave|api_?key)[^"]*"\s*:/i.test(fs.readFileSync(path.resolve(dist, '..', 'site.config.json'), 'utf8'))) erros.push('site.config.json: token ou chave privada');
if (erros.length) { console.error('Verificação reprovada:\n- ' + erros.join('\n- ')); process.exit(1); }
console.log(`Verificação aprovada: ${Object.keys(html).length} páginas, links, âncoras, metatags, contato, CSP e rodapé OAB.`);
if (minuta) console.log('Atenção: o aviso de privacidade é uma MINUTA. Veja CHECKLIST-PRIVACIDADE.md antes de aprovar.');
