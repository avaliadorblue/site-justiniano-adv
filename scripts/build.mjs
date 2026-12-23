// Gera o site estático em dist/. Uso: npm run build
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { transform } from 'esbuild';
import temaTailwind from '../tailwind.config.cjs';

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
const telLink = '+55' + cfg.telefoneExibido.replace(/\D/g, '');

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
const js = ler('site.js').replace("'{{WHATSAPP}}'", `'${whatsapp}'`);
gravar('site.js', (await transform(js, { minify: true, target: 'es2018' })).code);

const paginas = fs.readdirSync(path.join(src, 'paginas')).filter(f => f.endsWith('.html'));
await Promise.all(paginas.map(async arq => {
  const bruto = ler('paginas', arq);
  const { saudacao } = JSON.parse(bruto.match(/^<!--pagina (.*)-->\n/)[1]);
  let h = bruto.replace(/^<!--pagina .*-->\n/, '');
  while (h.includes('{{>')) h = h.replace(/\{\{>([\w.-]+)\}\}/g, (_, p) => ler('parciais', p.includes('.') ? p : p + '.html').trimEnd()); // um parcial pode conter outro
  const { css } = await postcss([tailwind({ ...temaTailwind, content: [{ raw: h + js, extension: 'html' }] })])
    .process('@tailwind base;@tailwind components;@tailwind utilities;', { from: undefined });
  const min = (await transform(css, { loader: 'css', minify: true })).code.trim();
  h = h.replace(/[ \t]*<!--[\s\S]*?-->\n?/g, '').replace('{{TAILWIND}}', () => min)
    .replaceAll('{{WA}}', `https://wa.me/${whatsapp}?text=${encodeURIComponent(saudacao)}`)
    .replaceAll('{{WAICON}}', ler('parciais', 'icone-whatsapp.txt').trim())
    .replaceAll('{{WHATSAPP}}', whatsapp).replaceAll('{{TELEFONE}}', cfg.telefoneExibido)
    .replaceAll('{{GOOGLE}}', google.replace(/&(?!amp;)/g, '&amp;')).replaceAll('{{INSTAGRAM}}', instagram).replaceAll('{{TEL_LINK}}', telLink).replaceAll('{{SITE}}', site)
    .replace(/\/assets\/([\w.-]+)/g, (_, n) => { if (!nomes[n]) throw new Error(`${arq}: falta src/assets/${n}`); return '/assets/' + nomes[n]; });
  const sobra = h.match(/\{\{[^}]*\}\}/);
  if (sobra) throw new Error(`${arq}: marcador não preenchido ${sobra[0]}`);
  fs.writeFileSync(path.join(dist, arq), h);
}));

const urls = paginas.filter(f => f !== '404.html').map(f => site + (f === 'index.html' ? '/' : '/' + f.replace('.html', ''))).sort();
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
for (const f of ['_headers', 'compartilhamento.jpg']) fs.copyFileSync(path.join(src, f), path.join(dist, f));
console.log(`Build concluído: ${paginas.length} páginas em dist/ (WhatsApp ${whatsapp})`);
