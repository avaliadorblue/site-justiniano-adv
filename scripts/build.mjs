// Gera o site estático em dist/. Uso: npm run build
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { build, transform } from 'esbuild';
import temaTailwind from '../tailwind.config.cjs';
import { lerAmbiente } from './ambiente.mjs';

const raiz = path.resolve(import.meta.dirname, '..');
const src = path.join(raiz, 'src'), dist = path.join(raiz, 'dist');
const ler = (...p) => fs.readFileSync(path.join(src, ...p), 'utf8');
const cfg = JSON.parse(fs.readFileSync(path.join(raiz, 'site.config.json'), 'utf8'));

// A variável de ambiente WHATSAPP_NUMERO, se existir, vale mais que o site.config.json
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
const whatsappExibido = whatsapp.replace(/^55(..)(\d+)(\d{4})$/, '($1) $2-$3'); // pode ser diferente do telefone de voz

// Rastreamento e newsletter: desligados, nenhum código, aviso ou identificador entra em dist/. Guia: TRACKING_SETUP.md
const amb = lerAmbiente(raiz), ligado = amb.midia || amb.newsletter;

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

if (ligado) gravar('rastreamento.js', (await build({ entryPoints: [path.join(src, 'rastreamento', 'index.ts')], bundle: true, write: false, format: 'iife', minify: true, target: 'es2020' })).outputFiles[0].text);

const paginas = fs.readdirSync(path.join(src, 'paginas')).filter(f => f.endsWith('.html'));
await Promise.all(paginas.map(async arq => {
  const bruto = ler('paginas', arq);
  const { situacao } = JSON.parse(bruto.match(/^<!--pagina (.*)-->\n/)[1]);
  let h = bruto.replace(/^<!--pagina .*-->\n/, '');
  while (h.includes('{{>')) h = h.replace(/\{\{>([\w.-]+)\}\}/g, (_, p) => ler('parciais', p.includes('.') ? p : p + '.html').trimEnd()); // um parcial pode conter outro
  const chave = arq === '404.html' ? 'erro_404' : arq.replace('.html', ''); // identificador fixo do arquivo, nunca o endereço acessado
  const tipo = { erro_404: 'erro', index: 'inicial', privacidade: 'institucional' }[chave] ?? 'tema';
  // O menu sem JavaScript repete os links do menu móvel, que continua sendo a única fonte
  h = h.replace('{{MENU_RESERVA}}', () => h.match(/<nav id="menu-movel"[^>]*>([\s\S]*?)<\/nav>/)[1].match(/<a [\s\S]*?<\/a>/g).filter(a => /href="(\/?#|\{\{CONTATO)/.test(a)).join(''));
  const rota = arq === 'index.html' ? '/' : '/' + arq.replace('.html', '');
  // Uma só fonte por página: og:title, og:description, canonical e og:url saem do title, da description e do nome do arquivo
  const titulo = h.match(/<title>([^<]+)<\/title>/)[1], descricao = h.match(/<meta name="description" content="([^"]+)"/)[1];
  h = h.replaceAll('{{TITULO}}', () => titulo.replace(/"/g, '&quot;')).replaceAll('{{DESCRICAO}}', () => descricao).replaceAll('{{URL}}', site + rota);
  // A política só deixa de ser minuta com aprovação expressa: campo ausente ou com outro valor mantém o noindex
  const condicoes = { rastreamento: ligado, midia: amb.midia, google: amb.google, avancado: amb.avancado, meta: !!amb.servicos.pixel, newsletterModal: amb.modal, newsletter: amb.newsletter, barra: tipo !== 'institucional', minuta: arq === 'privacidade.html' && situacao !== 'aprovada' };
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
    .replaceAll('{{PAGINA}}', chave).replaceAll('{{TIPO_PAGINA}}', tipo).replaceAll('{{CONTATO}}', tipo === 'institucional' ? '/#contato-direto' : '#contato-direto').replaceAll('{{RASTREAMENTO_JSON}}', amb.json).replaceAll('{{PROVEDORES}}', amb.provedores)
    .replaceAll('{{WA}}', `https://wa.me/${whatsapp}`)
    .replaceAll('{{WAICON}}', ler('parciais', 'icone-whatsapp.txt').trim())
    .replaceAll('{{WHATSAPP_EXIBIDO}}', whatsappExibido).replaceAll('{{TELEFONE}}', cfg.telefoneExibido)
    .replaceAll('{{GOOGLE}}', google.replace(/&(?!amp;)/g, '&amp;')).replaceAll('{{INSTAGRAM}}', instagram).replaceAll('{{TEL_LINK}}', telLink).replaceAll('{{SITE}}', site)
    .replace(/\/assets\/([\w.-]+)/g, (_, n) => { if (!nomes[n]) throw new Error(`${arq}: falta src/assets/${n}`); return '/assets/' + nomes[n]; });
  const sobra = h.match(/\{\{[^}]*\}\}/);
  if (sobra) throw new Error(`${arq}: marcador não preenchido ${sobra[0]}`);
  fs.writeFileSync(path.join(dist, arq), h);
}));

// Páginas com noindex (404 e aviso de privacidade em minuta) ficam fora do sitemap
const urls = paginas.filter(f => !/<meta name="robots" content="noindex/.test(fs.readFileSync(path.join(dist, f), 'utf8'))).map(f => site + (f === 'index.html' ? '/' : '/' + f.replace('.html', ''))).sort();
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
fs.copyFileSync(path.join(src, 'compartilhamento.jpg'), path.join(dist, 'compartilhamento.jpg'));
// A política de segurança (CSP) de src/_headers só aceita o próprio site. Com rastreamento aprovado e ligado, entram só os domínios de cada serviço.
let cabecalhos = ler('_headers');
if (amb.midia) {
  const g = amb.google, m = !!amb.servicos.pixel, abrir = { 'script-src': [g && 'https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net', m && 'https://connect.facebook.net'], 'img-src': [g && 'https://*.google-analytics.com https://www.googletagmanager.com https://googleads.g.doubleclick.net https://www.google.com https://www.google.com.br', m && 'https://www.facebook.com'], 'connect-src': [g && 'https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.g.doubleclick.net https://www.google.com', m && 'https://www.facebook.com'] };
  for (const [d, hosts] of Object.entries(abrir)) cabecalhos = cabecalhos.replace(new RegExp(`(${d} [^;]*)`), `$1 ${hosts.filter(Boolean).join(' ')}`);
}
fs.writeFileSync(path.join(dist, '_headers'), cabecalhos);
console.log(`Build concluído: ${paginas.length} páginas em dist/ (WhatsApp ${whatsapp}; rastreamento ${amb.midia ? 'ATIVO: ' + Object.keys(amb.servicos).join(', ') : 'desativado'}; newsletter ${amb.newsletter ? 'ATIVA' : 'desativada'})`);
