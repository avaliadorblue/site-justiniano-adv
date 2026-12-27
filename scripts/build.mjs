// Gera o site estático em dist/. Uso: npm run build
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { transform } from 'esbuild';
import temaTailwind from '../tailwind.config.cjs';
import { lerLocal } from './local.mjs';
import { INICIO, linhaRevisao, politicaDoSite, RESIDUO } from './politica.mjs';
import { destinosCsp, fornecedoresNa, lerAnuncios, VALIDADE_DIAS } from './anuncios.mjs';

const raiz = path.resolve(import.meta.dirname, '..');
const src = path.join(raiz, 'src'), dist = path.join(raiz, 'dist');
const ler = (...p) => fs.readFileSync(path.join(src, ...p), 'utf8').replace(/\r\n/g, '\n'); // o Git no Windows pode gravar CRLF: o resultado é o mesmo
const cfg = JSON.parse(fs.readFileSync(path.join(raiz, 'site.config.json'), 'utf8'));

// WHATSAPP_NUMERO, se existir, vale mais que "whatsapp" do site.config.json. Só muda o WhatsApp: a ligação sai sempre de "telefoneExibido", que pode ser outro número
const whatsapp = (process.env.WHATSAPP_NUMERO || cfg.whatsapp).replace(/\D/g, '');
if (!/^55[1-9]{2}\d{8,9}$/.test(whatsapp)) throw new Error(`Número de WhatsApp inválido: "${whatsapp}". Use 55 + DDD + número, só dígitos.`);
const site = cfg.dominio.replace(/\/+$/, '');
if (!/^https:\/\/[a-z0-9.-]+$/.test(site)) throw new Error(`Domínio inválido: "${cfg.dominio}". Exemplo: https://www.exemplo.adv.br`);
const instagram = cfg.instagram.replace(/^@/, '');
if (!/^[\w.]{1,30}$/.test(instagram)) throw new Error(`Instagram inválido: "${cfg.instagram}"`);
const google = cfg.perfilGoogle;
if (!/^https:\/\/(share\.google|maps\.app\.goo\.gl|g\.page|g\.co|(www\.)?google\.com|maps\.google\.com)\/[^\s"<>]+$/.test(google)) throw new Error(`Link do perfil no Google inválido: "${google}"`);
const telDigitos = cfg.telefoneExibido.replace(/\D/g, '');
if (!/^[1-9]{2}\d{8,9}$/.test(telDigitos)) throw new Error(`Telefone inválido: "${cfg.telefoneExibido}". Exemplo: (11) 4813-3970`);
const telLink = '+55' + telDigitos;
const local = lerLocal(cfg, whatsapp);
const whatsappExibido = whatsapp.replace(/^55(..)(\d+)(\d{4})$/, '($1) $2-$3'); // pode ser diferente do telefone de voz

// Atos oficiais citados nas páginas, com {{ATO chave|texto}}. Só entra endereço oficial conferido: docs/revisao-juridica.md
const planalto = 'https://www.planalto.gov.br/ccivil_03/';
const ATOS = {
  cc: planalto + 'leis/2002/l10406compilada.htm', ctn: planalto + 'leis/l5172compilado.htm', cpc: planalto + '_ato2015-2018/2015/lei/l13105.htm',
  l5868: planalto + 'leis/l5868.htm', l6015: planalto + 'leis/l6015compilada.htm', l6766: planalto + 'leis/l6766compilado.htm', l10267: planalto + 'leis/leis_2001/l10267.htm',
  l13097: planalto + '_ato2015-2018/2015/lei/l13097.htm', l13465: planalto + '_ato2015-2018/2017/lei/l13465.htm', l14382: planalto + '_ato2019-2022/2022/lei/l14382.htm',
  d4449: planalto + 'decreto/2002/d4449compilado.htm', d12689: planalto + '_ato2023-2026/2025/decreto/D12689.htm',
  cnj150: 'https://atos.cnj.jus.br/atos/detalhar/5258', cnj571: 'https://atos.cnj.jus.br/atos/detalhar/5705',
  cg17: 'https://extrajudicial.tjsp.jus.br/pexPtl/visualizarDetalhesPublicacao.do?cdTipopublicacao=3&nuSeqpublicacao=351',
  itcmd: 'https://www.al.sp.gov.br/repositorio/legislacao/lei/2000/lei-10705-28.12.2000.html', itu38: 'https://siave.camaraitu.sp.gov.br/Documentos/Documento/31364',
  sumula239: 'https://scon.stj.jus.br/SCON/sumstj/toc.jsp?sumula=239.num.',
  tema985: 'https://processo.stj.jus.br/repetitivos/temas_repetitivos/pesquisa.jsp?novaConsulta=true&tipo_pesquisa=T&cod_tema_inicial=985&cod_tema_final=985',
};
// Nome de cada ato na lista "Fontes oficiais citadas", que o build monta com os atos usados na página
const NOMES = {
  cc: 'Código Civil', ctn: 'Código Tributário Nacional', cpc: 'Código de Processo Civil', l5868: 'Lei 5.868/1972', l6015: 'Lei 6.015/1973 (Registros Públicos)', l6766: 'Lei 6.766/1979', l10267: 'Lei 10.267/2001',
  l13097: 'Lei 13.097/2015', l13465: 'Lei 13.465/2017', l14382: 'Lei 14.382/2022', d4449: 'Decreto 4.449/2002', d12689: 'Decreto 12.689/2025', cnj150: 'Provimento CNJ 150/2023', cnj571: 'Resolução CNJ 571/2024',
  cg17: 'Provimento CG 17/2026 (TJSP)', itcmd: 'Lei estadual 10.705/2000 (SP)', itu38: 'Lei Complementar 38/2019 (Itu)', sumula239: 'Súmula 239 do STJ', tema985: 'Tema 985 do STJ',
};
const escapar = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = d => JSON.stringify(d).replace(/</g, '\\u003c'); // "<" escapado: nenhum texto fecha o <script>
// Serviço e trilha das páginas de tema. Dois níveis: todas são acessíveis direto da página inicial
const grafoServico = (tema, url) => `<script type="application/ld+json">${jsonLd({ '@context': 'https://schema.org', '@graph': [
  { '@type': 'Service', '@id': url + '#servico', name: tema, url, provider: { '@id': site + '/#escritorio' } },
  { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Início', item: site + '/' }, { '@type': 'ListItem', position: 2, name: tema, item: url }] },
] })}</script>`;

// Anúncios: desligados, nenhum código, aviso ou identificador entra em dist/. Guia: CAMPANHAS.md
const ads = lerAnuncios(cfg);
for (const a of ads.avisos) console.warn('Aviso, anúncios: ' + a);
const politica = politicaDoSite(raiz);
if (ads.ativo && !politica.aprovada) throw new Error('Anúncios bloqueados: ads.ativo está ligado, mas o aviso de privacidade ainda é minuta. Veja CAMPANHAS.md');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });

// Assets com código do conteúdo no nome: podem ficar em cache por um ano sem risco de versão velha
const nomes = {};
function gravar(nome, dados) {
  const { name, ext } = path.parse(nome);
  const final = `${name}.${createHash('sha256').update(dados).digest('hex').slice(0, 8)}${ext}`;
  fs.writeFileSync(path.join(dist, 'assets', final), dados);
  nomes[nome] = final;
}
for (const f of fs.readdirSync(path.join(src, 'assets'))) gravar(f, fs.readFileSync(path.join(src, 'assets', f)));
const js = ler('site.js');
gravar('site.js', (await transform(js, { minify: true, target: 'es2018' })).code);

if (ads.ativo) gravar('medicao.js', (await transform(ler('medicao.js'), { minify: true, target: 'es2020' })).code);

/** Primeira parte capturada; se o trecho não existir, o erro diz qual arquivo e o que falta */
const capturar = (texto, re, arq, falta) => { const m = texto.match(re); if (!m) throw new Error(`${arq}: falta ${falta}`); return m[1]; };

// Um parcial pode conter outro e se repetir entre irmãos. A pilha é de cada ramo: só acusa ciclo quando um parcial inclui a si mesmo
function expandir(h, pilha = []) {
  const pronto = h.replace(/\{\{>([\w.-]+)\}\}/g, (_, p) => {
    const nome = p.includes('.') ? p : p + '.html';
    if (pilha.includes(nome)) throw new Error('Ciclo ' + [...pilha, nome].join(' → '));
    return expandir(ler('parciais', nome).trimEnd(), [...pilha, nome]);
  });
  if (pronto.includes('{{>')) throw new Error('Parcial inválido em ' + (pilha.join(' → ') || 'página'));
  return pronto;
}

// Só configuração pública e validada. "aqui": fornecedores que podem funcionar nesta página. Nas demais, só se revê a escolha
const medicaoJson = tipo => { const { google, meta } = fornecedoresNa(ads, tipo); return jsonLd({ host: ads.host, versao: ads.versao, dias: VALIDADE_DIAS, aqui: { google: !!google, meta: !!meta }, google: ads.google, meta: ads.meta }); };

const tipoDe = nome => ({ 404: 'erro', index: 'inicial', privacidade: 'institucional' })[nome] ?? 'tema';
const paginas = fs.readdirSync(path.join(src, 'paginas')).filter(f => f.endsWith('.html'));
await Promise.all(paginas.map(async arq => {
  const bruto = ler('paginas', arq);
  const comentario = capturar(bruto, INICIO, arq, 'o comentário <!--pagina {...}--> na primeira linha');
  let dados; try { dados = JSON.parse(comentario); } catch { throw new Error(`${arq}: JSON inválido no comentário da primeira linha`); }
  const { tema } = dados;
  let h; try { h = expandir(bruto.replace(INICIO, '')); } catch (e) { throw new Error(`${arq}: ${e.message}`, { cause: e }); }
  const chave = arq === '404.html' ? 'erro_404' : arq.replace('.html', ''); // identificador fixo do arquivo, nunca o endereço acessado
  const tipo = tipoDe(arq.replace('.html', ''));
  if ((tipo === 'tema') !== (typeof tema === 'string' && tema.trim() !== '')) throw new Error(`${arq}: "tema" na primeira linha é obrigatório nas páginas de serviço, e só nelas`);
  // O menu sem JavaScript repete os links do menu móvel, que continua sendo a única fonte
  h = h.replace('{{MENU_RESERVA}}', () => (capturar(h, /<nav id="menu-movel"[^>]*>([\s\S]*?)<\/nav>/, arq, 'o menu móvel').match(/<a [\s\S]*?<\/a>/g) ?? []).filter(a => /href="(\/?#|\{\{CONTATO)/.test(a)).join(''));
  const rota = arq === 'index.html' ? '/' : '/' + arq.replace('.html', '');
  // Uma só fonte por página: og:title, og:description, canonical e og:url saem do title, da description e do nome do arquivo
  const titulo = capturar(h, /<title>([^<]+)<\/title>/, arq, 'title'), descricao = capturar(h, /<meta name="description" content="([^"]+)"/, arq, 'description');
  h = h.replaceAll('{{TITULO}}', () => titulo.replace(/"/g, '&quot;')).replaceAll('{{DESCRICAO}}', () => descricao).replaceAll('{{URL}}', site + rota);
  if (tema) h = h.replaceAll('{{TEMA}}', () => escapar(tema)).replace('{{SERVICO_JSON}}', () => grafoServico(tema, site + rota));
  if (tipo !== 'tema' && dados.revisao !== undefined) throw new Error(`${arq}: "revisao" só vale nas páginas de tema`);
  h = h.replace('{{FONTES}}', () => {
    const citados = [...new Set([...h.matchAll(/\{\{ATO (\w+)\|/g)].map(m => m[1]))];
    return `<h3 class="mt-6 font-semibold text-verde">Fontes oficiais citadas</h3><ul class="mt-2">${citados.map(k => `<li>{{ATO ${k}|${NOMES[k] ?? k}}}</li>`).join('')}</ul>${linhaRevisao(dados, arq)}`;
  });
  h = h.replace(/\{\{ATO (\w+)\|([^}]+)\}\}/g, (_, k, texto) => { if (!ATOS[k]) throw new Error(`${arq}: ato oficial desconhecido "${k}"`); return `<a class="underline underline-offset-4" href="${escapar(ATOS[k])}" target="_blank" rel="noopener">${texto}</a>`; });
  h = h.replaceAll('{{VERSAO_AVISO}}', () => escapar(politica.versao));
  const condicoes = { anuncios: ads.ativo, google: !!ads.google, meta: !!ads.meta, doisFornecedores: !!(ads.google && ads.meta), barra: tipo !== 'institucional', minuta: arq === 'privacidade.html' && !politica.aprovada };
  for (const [nome, vale] of Object.entries(condicoes)) h = h.replace(new RegExp(`\\{\\{([#^])${nome}\\}\\}\\n?([\\s\\S]*?)\\{\\{/${nome}\\}\\}\\n?`, 'g'), (_, t, c) => (t === '#') === vale ? c : '');
  const { css } = await postcss([tailwind({ ...temaTailwind, content: [{ raw: h + js, extension: 'html' }] })])
    .process('@tailwind base;@tailwind components;@tailwind utilities;', { from: undefined });
  h = h.replace(/[ \t]*<!--[\s\S]*?-->\n?/g, '').replace('{{TAILWIND}}', () => css);
  // Minifica o CSS inteiro da página. Ele fica no HTML: em arquivo separado, a primeira visita ficou mais lenta (docs/desempenho.md)
  for (const [tudo, estilo] of h.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
    const min = (await transform(estilo, { loader: 'css', minify: true })).code.trim();
    h = h.replace(tudo, () => `<style>${min}</style>`);
  }
  h = h
    .replaceAll('{{PAGINA}}', chave).replaceAll('{{TIPO_PAGINA}}', tipo).replaceAll('{{CONTATO}}', tipo === 'institucional' ? '/#contato-direto' : '#contato-direto').replaceAll('{{MEDICAO_JSON}}', () => medicaoJson(tipo)).replaceAll('{{DIAS_ESCOLHA}}', String(VALIDADE_DIAS)).replaceAll('{{FORNECEDORES}}', [ads.google && 'o Google', ads.meta && 'a Meta'].filter(Boolean).join(' e '))
    .replace(/\{\{([A-Z_]+)\}\}/g, (tudo, k) => local[k] ?? tudo)
    .replaceAll('{{WAICON}}', ler('parciais', 'icone-whatsapp.txt').trim())
    .replaceAll('{{WHATSAPP_EXIBIDO}}', whatsappExibido).replaceAll('{{TELEFONE}}', cfg.telefoneExibido)
    .replaceAll('{{GOOGLE}}', google.replace(/&(?!amp;)/g, '&amp;')).replaceAll('{{GOOGLE_JSON}}', () => jsonLd(google.replace(/&amp;/g, '&')).slice(1, -1)).replaceAll('{{INSTAGRAM}}', instagram).replaceAll('{{TEL_LINK}}', telLink).replaceAll('{{HOST}}', new URL(site).hostname).replaceAll('{{SITE}}', site)
    .replace(/\/assets\/([\w.-]+)/g, (_, n) => { if (!nomes[n]) throw new Error(`${arq}: falta src/assets/${n}`); return '/assets/' + nomes[n]; });
  const sobra = h.match(/\{\{[^\n<"]{0,40}/); // também sem as chaves de fechamento
  if (sobra) throw new Error(`${arq}: marcador não preenchido ${sobra[0]}`);
  const resto = arq === 'privacidade.html' && politica.aprovada && h.replace(/<style>[\s\S]*?<\/style>/g, '').match(RESIDUO);
  if (resto) throw new Error(`${arq}: versão aprovada ainda contém "${resto[0]}"`);
  fs.writeFileSync(path.join(dist, arq), h);
}));

// Páginas com noindex (404 e aviso de privacidade em minuta) ficam fora do sitemap
const urls = paginas.filter(f => !/<meta name="robots" content="noindex/.test(fs.readFileSync(path.join(dist, f), 'utf8'))).map(f => site + (f === 'index.html' ? '/' : '/' + f.replace('.html', ''))).sort();
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
fs.copyFileSync(path.join(src, 'compartilhamento.jpg'), path.join(dist, 'compartilhamento.jpg'));
fs.copyFileSync(path.join(src, 'licencas.txt'), path.join(dist, 'licencas.txt')); // a licença das fontes exige acompanhar cada cópia
// A política de segurança (CSP) de src/_headers só aceita o próprio site. Com anúncios ligados, cada página em que um fornecedor funciona troca a regra geral
// por uma própria, só com os destinos dos fornecedores ligados. A 404, a privacidade e as prévias
// ficam com a regra geral. O endereço completo é necessário: com só "/", a Cloudflare aplica a regra antes da geral e a inicial recebe as duas.
let cabecalhos = ler('_headers');
if (ads.ativo) for (const arq of paginas) {
  const chave = arq.replace('.html', '');
  const destinos = destinosCsp(fornecedoresNa(ads, tipoDe(chave)));
  if (!Object.values(destinos).flat().length) continue;
  let csp = capturar(ler('_headers'), /Content-Security-Policy: (.*)/, '_headers', 'a CSP');
  for (const [d, hosts] of Object.entries(destinos)) if (hosts.length) csp = csp.replace(new RegExp(`(${d} [^;]*)`), `$1 ${hosts.join(' ')}`);
  cabecalhos = cabecalhos.trimEnd() + `\n\nhttps://${ads.host}/${chave === 'index' ? '' : chave}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${csp}\n`;
}
fs.writeFileSync(path.join(dist, '_headers'), cabecalhos);
console.log(`Build concluído: ${paginas.length} páginas em dist/ (WhatsApp ${whatsapp}; anúncios ${ads.ativo ? 'LIGADOS: ' + [ads.google && 'Google', ads.meta && 'Meta'].filter(Boolean).join(' e ') : 'desligados'})`);
