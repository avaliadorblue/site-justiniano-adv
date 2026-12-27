// Testes do build e do verificador com exemplos isolados: cada um altera uma cópia em .testes/, nunca o site nem dist/.
// Uso: node --test scripts/testar.mjs. Também roda com npm test, por testes/estaticos/build.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { copiar, RAIZ, rodar } from '../testes/apoio/copia.mjs';
import { lerPolitica, linhaRevisao } from './politica.mjs';

let dir;
const arq = p => path.join(dir, ...p.split('/')), leia = p => fs.readFileSync(arq(p), 'utf8'), PAG = 'src/paginas/inventario.html';
before(() => { dir = copiar('testar'); const r = rodar('build.mjs', dir); assert.ok(r.ok, r.saida); });
after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** Aplica as mudanças (arquivo: função ou texto novo), roda os scripts pedidos e desfaz tudo. */
function com(mudancas, scripts, conferir, env) {
  const antes = Object.keys(mudancas).map(f => [f, fs.existsSync(arq(f)) ? fs.readFileSync(arq(f)) : null]);
  const doDist = !scripts.includes('build.mjs');
  try {
    for (const [f, m] of Object.entries(mudancas)) {
      const original = fs.existsSync(arq(f)) ? leia(f) : '', depois = typeof m === 'function' ? m(original) : m;
      assert.notEqual(depois, original, `${f}: a mudança simulada não alterou o arquivo`);
      fs.writeFileSync(arq(f), depois);
    }
    let r; for (const s of scripts) { r = rodar(s, dir, env); if (!r.ok) break; }
    conferir(r);
  } finally {
    for (const [f, b] of antes) if (b) fs.writeFileSync(arq(f), b); else fs.rmSync(arq(f), { force: true });
    if (!doDist) assert.ok(rodar('build.mjs', dir).ok, 'a cópia não voltou ao normal');
  }
}
const TUDO = ['build.mjs', 'verificar.mjs'];
const passa = conferir => r => { assert.ok(r.ok, r.saida); conferir?.(); };
const falha = msg => r => { assert.equal(r.ok, false, 'o erro foi aceito'); assert.match(r.saida, msg); };
const noRodape = trecho => h => h.replace('</footer>', () => trecho + '</footer>');
const todosOsTextos = () => ['src/paginas', 'src/parciais'].flatMap(d => fs.readdirSync(arq(d)).map(f => `${d}/${f}`)).concat('src/_headers', 'src/site.js');

test('site atual: build e verificação aprovados', () => { const r = rodar('verificar.mjs', dir); assert.ok(r.ok, r.saida); });

// Parciais
const noMain = trecho => h => h.replace('</main>', () => trecho + '</main>');
test('ciclo A → B → A interrompe o build e mostra o caminho', () => com(
  { 'src/parciais/a.html': '<p>{{>b}}</p>', 'src/parciais/b.html': '<i>{{>a}}</i>', [PAG]: noMain('{{>a}}') }, TUDO, falha(/inventario\.html: Ciclo a\.html → b\.html → a\.html/)));
test('parcial que inclui a si mesmo', () => com({ 'src/parciais/a.html': '{{>a}}', [PAG]: noMain('{{>a}}') }, TUDO, falha(/Ciclo a\.html → a\.html/)));
test('parcial repetido entre irmãos e em ramos diferentes é aceito', () => com(
  { 'src/parciais/folha.html': '<b>folha</b>', 'src/parciais/ramo.html': '{{>folha}}{{>folha}}', [PAG]: noMain('<p>{{>folha}}{{>ramo}}{{>ramo}}</p>') }, TUDO,
  passa(() => assert.ok(leia('dist/inventario.html').includes('<p>' + '<b>folha</b>'.repeat(5) + '</p>')))));
test('marcador de parcial sem fechamento', () => com({ [PAG]: noMain('{{>contato') }, TUDO, falha(/inventario\.html: Parcial inválido em página/)));
test('marcador de parcial incompleto dentro de outro parcial', () => com({ 'src/parciais/contato.html': s => s + '{{>x' }, TUDO, falha(/Parcial inválido em contato\.html/)));
test('parcial que não existe', () => com({ [PAG]: noMain('{{>nao-existe}}') }, TUDO, falha(/inventario\.html:.*nao-existe\.html/)));
test('marcador comum sem fechamento', () => com({ [PAG]: noMain('<p>{{SITE</p>') }, TUDO, falha(/marcador não preenchido \{\{SITE/)));

// Primeira linha e fim de linha
test('fontes em CRLF geram o mesmo dist', () => {
  const dist = () => Object.fromEntries(fs.readdirSync(arq('dist'), { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)).map(f => [f, fs.readFileSync(f).toString('base64')]));
  const lf = dist();
  com(Object.fromEntries(todosOsTextos().map(f => [f, s => s.replace(/\r?\n/g, '\r\n') + (s.includes('\n') ? '' : '\r\n')])), TUDO, passa(() => assert.deepEqual(dist(), lf)));
});
test('página sem o comentário inicial', () => com({ [PAG]: h => h.replace(/^.*\n/, '') }, TUDO, falha(/inventario\.html: falta o comentário <!--pagina/)));
test('comentário inicial com JSON inválido', () => com({ [PAG]: h => h.replace(/^<!--pagina .*-->/, '<!--pagina {tema}-->') }, TUDO, falha(/inventario\.html: JSON inválido/)));
test('página sem title', () => com({ [PAG]: h => h.replace(/<title>.*<\/title>/, '') }, TUDO, falha(/inventario\.html: falta title/)));

// Configuração
test('trocar o domínio atualiza o texto e o link do contato', () => com(
  { 'site.config.json': s => s.replace('https://www.justiniano.adv.br', 'https://exemplo.adv.br') }, TUDO,
  passa(() => assert.match(leia('dist/index.html'), /href="https:\/\/exemplo\.adv\.br\/">exemplo\.adv\.br<\/a>/))));
test('WHATSAPP_NUMERO muda só o WhatsApp; o telefone de voz continua o do site.config.json', () => com({}, TUDO, passa(() => {
  const h = leia('dist/index.html'), rodape = h.match(/<footer[\s\S]*<\/footer>/)[0];
  assert.deepEqual([...new Set(h.match(/https:\/\/wa\.me\/[^"]*/g))], [`https://wa.me/5511900000000?text=${encodeURIComponent(JSON.parse(leia('site.config.json')).mensagemWhatsApp)}`]);
  assert.ok(rodape.includes('(11) 90000-0000') && rodape.includes('href="tel:+551148133970"') && rodape.includes('(11) 4813-3970'));
}), { WHATSAPP_NUMERO: '+55 (11) 90000-0000' }));
test('mensagem somada ao link do WhatsApp na fonte', () => com({ 'src/parciais/aviso-contato.html': s => s.replace('{{WA}}', '{{WA}}%20Ol%C3%A1') }, TUDO, falha(/link do WhatsApp com texto ou parâmetro/)));

// Aviso de privacidade: minuta, aprovação e guarda de publicação. Datas sintéticas, só nas cópias
const POL = 'src/paginas/privacidade.html', DISTPOL = 'dist/privacidade.html', META = /^<!--pagina .*-->/;
const situar = (meta, mudar = h => h) => h => mudar(h.replace(META, () => `<!--pagina ${typeof meta === 'string' ? meta : JSON.stringify(meta)}-->`));
const APROVADA = { situacao: 'aprovada', dataRevisao: '2026-01-15' };
test('repositório: minuta sem data, com noindex e fora do sitemap', () => {
  assert.match(leia(POL), /^<!--pagina \{"situacao":"minuta","dataRevisao":null\}-->/);
  const h = leia(DISTPOL);
  assert.ok(h.includes('Minuta em revisão, sem aprovação final.') && h.includes('Este texto ainda não passou pela validação final do responsável.') && h.includes('content="noindex"'));
  assert.ok(!leia('dist/sitemap.xml').includes('/privacidade'));
});
test('data da política: calendário, futuro e formato', () => {
  const agora = new Date('2026-03-10T01:00:00Z'), le = (situacao, dataRevisao) => lerPolitica({ situacao, dataRevisao }, agora); // em São Paulo ainda é dia 9
  assert.deepEqual(le('aprovada', '2026-03-09'), { aprovada: true, versao: 'Aviso de privacidade revisado em 9 de março de 2026.' });
  assert.deepEqual(le('minuta', '2024-02-29'), { aprovada: false, versao: 'Minuta de 29 de fevereiro de 2024, sem aprovação final.' });
  assert.deepEqual(le('minuta', null), { aprovada: false, versao: 'Minuta em revisão, sem aprovação final.' });
  for (const d of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-3-9', '09/03/2026', '', 20260309, true]) assert.throws(() => le('aprovada', d), /"dataRevisao" inválida/, String(d));
  assert.throws(() => le('aprovada', '2026-03-10'), /no futuro/); assert.throws(() => le('aprovada', null), /exige "dataRevisao"/);
  for (const s of ['Aprovada', 'final', '', undefined, null, true]) assert.throws(() => le(s, '2026-03-09'), /"situacao" deve ser/, String(s));
});
for (const [nome, meta] of [['compacto', JSON.stringify(APROVADA)], ['com espaços e outra ordem', '{ "dataRevisao" : "2026-01-15",  "situacao" : "aprovada" }']])
  test(`versão aprovada, JSON ${nome}: sem marcas de minuta, indexável e com data`, () => com({ [POL]: situar(meta) }, [...TUDO, 'guarda-publicacao.mjs'], passa(() => {
    const h = leia(DISTPOL);
    assert.ok(h.includes('Aviso de privacidade revisado em 15 de janeiro de 2026.')); assert.doesNotMatch(h, /minuta|noindex/i);
    assert.ok(leia('dist/sitemap.xml').includes('/privacidade</loc>'));
  })));
for (const [nome, trecho] of [['frase de minuta', '<p>Minuta de 25 de dezembro de 2026, sem aprovação final.</p>'], ['"Minuta em revisão"', '<p>Minuta em revisão</p>'], ['campo pendente', '<b data-pendente>x</b>'], ['texto por preencher', '<p>CNPJ: a preencher</p>']])
  test(`versão aprovada com ${nome} é recusada no build e no verificador`, () => {
    com({ [POL]: situar(APROVADA, h => h.replace('</main>', () => trecho + '</main>')) }, TUDO, falha(/versão aprovada ainda contém/));
    com({ [POL]: situar(APROVADA) }, TUDO, passa(() => { fs.writeFileSync(arq(DISTPOL), leia(DISTPOL).replace('</main>', () => trecho + '</main>')); falha(/ainda tem marcas de minuta/)(rodar('verificar.mjs', dir)); }));
  });
for (const [nome, meta, msg] of [['situação desconhecida', { situacao: 'final', dataRevisao: '2026-01-15' }, /"situacao" deve ser/], ['aprovada sem data', { situacao: 'aprovada', dataRevisao: null }, /exige "dataRevisao"/], ['data impossível', { situacao: 'aprovada', dataRevisao: '2026-02-30' }, /"dataRevisao" inválida/], ['data futura', { situacao: 'aprovada', dataRevisao: '2999-01-01' }, /no futuro/]])
  test(`política com ${nome} interrompe o build`, () => com({ [POL]: situar(meta) }, TUDO, falha(msg)));
test('guarda de publicação: recusa a minuta e é o primeiro passo de "npm run deploy"', () => {
  falha(/Publicação bloqueada: .*ainda não foi aprovado/)(rodar('guarda-publicacao.mjs', dir));
  const { scripts } = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8')); // só confere o texto: nada é publicado
  assert.equal(scripts.deploy, 'node scripts/guarda-publicacao.mjs && npm run build && wrangler deploy');
  assert.doesNotMatch(scripts.build + scripts.preview, /guarda/);
});

// Revisão jurídica por página: nada aparece sem registro. Nome e data sintéticos, só nas cópias
const revisada = revisao => h => h.replace(/^<!--pagina (.*)-->/, (_, j) => `<!--pagina ${JSON.stringify({ ...JSON.parse(j), revisao })}-->`);
const REVISAO = { data: '2026-01-15', revisor: 'Pessoa de Teste' }, CADERNO = 'REVISAO-EDITORIAL.md', registro = '| [/inventario](x) | 2026-01-15 | Pessoa de Teste |\n';
test('repositório: nenhuma página exibe revisor ou data, e o caderno tem uma linha por tema', () => {
  const temas = fs.readdirSync(arq('src/paginas')).map(f => f.replace('.html', '')).filter(p => !['index', '404', 'privacidade'].includes(p));
  for (const p of temas) assert.doesNotMatch(leia(`dist/${p}.html`), /<time|Revisão jurídica/);
  const linhas = fs.readFileSync(path.join(RAIZ, CADERNO), 'utf8').split('\n').map(l => l.match(/^\| \[\/([\w-]+)\]\(/)?.[1]).filter(Boolean);
  assert.deepEqual(linhas.sort(), temas.sort());
});
test('revisão registrada: data e revisor junto às fontes', () => com({ [PAG]: revisada(REVISAO), [CADERNO]: registro }, TUDO, passa(() => {
  assert.match(leia('dist/inventario.html'), /Fontes oficiais citadas<\/h3><ul[\s\S]*?<\/ul><p[^>]*>Revisão jurídica: <time datetime="2026-01-15">15 de janeiro de 2026<\/time>, por Pessoa de Teste\.<\/p>/);
  assert.doesNotMatch(leia('dist/usucapiao.html'), /<time/);
})));
test('revisão sem registro no caderno é recusada', () => com({ [PAG]: revisada(REVISAO) }, TUDO, falha(/revisão sem registro em REVISAO-EDITORIAL\.md/)));
test('revisão com data ou revisor inválidos', () => {
  const le = r => linhaRevisao({ revisao: r }, 'x', new Date('2026-03-10T01:00:00Z'));
  assert.equal(linhaRevisao({}), '');
  for (const d of ['2026-02-30', '10/03/2026', null, undefined]) assert.throws(() => le({ ...REVISAO, data: d }), /"revisao.data" inválida/);
  assert.throws(() => le({ ...REVISAO, data: '2026-03-10' }), /no futuro/);
  for (const r of ['', 'a', null, '<b>nome</b>']) assert.throws(() => le({ ...REVISAO, revisor: r }), /exige "revisor"/);
  assert.throws(() => le(null), /exige "revisor"/);
});

// Verificador: cada erro é colocado direto na saída da cópia
const D = 'dist/inventario.html';
for (const [nome, mudancas, msg] of [
  ['link para página ausente', { [D]: noRodape('<a href="/ausente">x</a>') }, /destino inexistente \/ausente/],
  ['srcset com arquivo ausente', { [D]: noRodape('<img alt="" src="/compartilhamento.jpg" srcset="/compartilhamento.jpg 1x, /assets/ausente.webp 2x">') }, /srcset com recurso inexistente/],
  ['link do WhatsApp com consulta', { [D]: h => h.replace(/(wa\.me\/\d+)\?text=[^"]*"/, '$1?text=oi"') }, /link do WhatsApp com texto ou parâmetro/],
  ['href vazio', { [D]: noRodape('<a href="">x</a>') }, /href ou src vazio/],
  ['href só com "#"', { [D]: noRodape('<a href="#">x</a>') }, /href ou src vazio/],
  ['fragmento de SVG ausente', { [D]: noRodape('<svg><use href="#nada"/></svg>') }, /símbolo de SVG inexistente|âncora inexistente/],
  ['aria-controls sem destino', { [D]: noRodape('<span aria-controls="nada">x</span>') }, /aria-controls aponta para id inexistente "nada"/],
  ['campo sem label', { [D]: h => h.replace('<label for="rascunho"', '<label') }, /campo sem label/],
  ['id duplicado', { [D]: noRodape('<i id="inicio"></i>') }, /id repetido inicio/],
  ['título igual ao de outra página', { [D]: h => h.replace(/<title>.*?<\/title>/, () => leia('dist/usucapiao.html').match(/<title>.*?<\/title>/)[0]) }, /título ou descrição igual a/],
  ['descrição igual à de outra página', { [D]: h => h.replace(/<meta name="description"[^>]*>/, () => leia('dist/usucapiao.html').match(/<meta name="description"[^>]*>/)[0]) }, /título ou descrição igual a/],
  ['descrição longa', { [D]: h => h.replace('<meta name="description" content="', '$&' + 'Texto longo. '.repeat(5)) }, /description com \d+ caracteres/],
  ['página sem title', { [D]: h => h.replace(/<title>.*?<\/title>/, '') }, /falta title/],
  ['og:url de outra página', { [D]: h => h.replace(/(property="og:url" content="[^"]*)inventario/, '$1usucapiao') }, /canonical e og:url/],
  ['marcador residual', { [D]: noRodape('<p>{{SITE</p>') }, /marcador residual/],
  ['fechamento de marcador residual', { [D]: noRodape('<p>x}}</p>') }, /marcador residual/],
  ['página acima do limite de tamanho', { [D]: noRodape(`<p>${'x'.repeat(50_000)}</p>`) }, /acima do limite de 100 kB/],
  ['versão do aviso diferente da situação', { 'dist/privacidade.html': h => h.replace('Minuta em revisão, sem aprovação final.', 'Aviso final.') }, /diferente da situação registrada/],
  ['licença das fontes ausente', { 'dist/licencas.txt': 'x' }, /licencas\.txt/],
]) test(`verificador recusa: ${nome}`, () => com(mudancas, ['verificar.mjs'], falha(msg)));

