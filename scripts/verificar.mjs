// Confere o conteúdo de dist/ e interrompe o build se algo estiver faltando
import fs from 'node:fs';
import path from 'node:path';
const dist = path.resolve(import.meta.dirname, '..', 'dist');
const erros = [], html = {};
for (const f of fs.readdirSync(dist)) if (f.endsWith('.html')) html[f] = fs.readFileSync(path.join(dist, f), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const ids = Object.fromEntries(Object.entries(html).map(([f, h]) => [f, [...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1])]));

for (const [f, h] of Object.entries(html)) {
  const exige = (nome, re) => { if (!re.test(h)) erros.push(`${f}: falta ${nome}`); };
  exige('title', /<title>[^<]{10,}<\/title>/);
  exige('description', /<meta name="description" content="[^"]{30,}"/);
  exige('viewport', /<meta name="viewport" content="width=device-width/);
  exige('advogado e OAB no rodapé', /<footer[\s\S]*Diego Justiniano da Silva[\s\S]*OAB\/SP nº(&nbsp;|\s)376\.601[\s\S]*<\/footer>/);
  exige('perfil do Google no rodapé', /<footer[\s\S]*>Perfil do escritório no Google<\/a>[\s\S]*<\/footer>/);
  exige('Instagram no rodapé', /<footer[\s\S]*https:\/\/www\.instagram\.com\/[\w.]+\/"[\s\S]*<\/footer>/);
  if (f !== '404.html') exige('OAB na abertura', /id="inicio"[\s\S]*?OAB\/SP nº(&nbsp;|\s)376\.601[\s\S]*?<\/section>/);
  exige('aviso do Provimento 205/2021 no rodapé', /<footer[\s\S]*Provimento nº 205\/2021[\s\S]*<\/footer>/);
  if (f !== '404.html') { exige('canonical', /<link rel="canonical"/); exige('formulário', /<form [^>]*data-lead/); for (const v of ['nome', 'telefone', 'resumo']) exige('campo ' + v, new RegExp(`data-valida="${v}"[^>]*required`)); }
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
if (!html['404.html']) erros.push('falta 404.html');
if (erros.length) { console.error('Verificação reprovada:\n- ' + erros.join('\n- ')); process.exit(1); }
console.log(`Verificação aprovada: ${Object.keys(html).length} páginas, links, âncoras, metatags, formulários e rodapé OAB.`);
