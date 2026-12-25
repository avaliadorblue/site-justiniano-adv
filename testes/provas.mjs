// Prova de que os testes detectam regressões: reintroduz erros antigos em cópias e exige que o teste certo falhe,
// pelo motivo certo. Antes, exige que os mesmos testes passem na versão atual. Uso: npm run test:provas
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { RAIZ, copiar, rodar, trocar } from './apoio/copia.mjs';

const js = d => path.join(d, 'src', 'site.js'), css = d => path.join(d, 'src', 'parciais', 'estilos-comuns.css');
const PROVAS = [
  {
    nome: 'previa-apagada', erro: 'a prévia apagada volta a ser montada com as respostas',
    mudar: d => trocar(js(d), 'if (!editado) texto.value = resumo();', 'if (!editado || !texto.value.trim()) texto.value = resumo();'),
    teste: 'triagem.spec.mjs', filtro: 'inventario edição, exclusão e espaços', motivo: /toHaveValue/,
  },
  {
    nome: 'previa-historico', erro: 'voltar ou recarregar restaura respostas e prévia (comportamento da versão auditada)',
    mudar: d => trocar(js(d), 'form.reset(); exibirTelefone(); atualizar();', 'exibirTelefone(); atualizar();'),
    teste: 'triagem.spec.mjs', filtro: 'inventario histórico', motivo: /restaurada pelo histórico/,
  },
  {
    nome: 'barra-cortada', erro: 'barra antiga, com colunas fixas e texto sem quebra, corta a 320 px',
    mudar: d => {
      trocar(css(d), 'grid-template-columns:repeat(auto-fit, minmax(min(100%, 8.25rem), 1fr))', 'grid-template-columns:3fr 2fr');
      trocar(css(d), 'gap:.4em; min-width:0; min-height:44px;', 'gap:.4em; min-width:auto; white-space:nowrap; min-height:44px;');
      trocar(path.join(d, 'src', 'paginas', 'averbacao-de-construcao.html'), '"rotulo": "Ver Contatos"', '"rotulo": "Verificar Minha Obra"');
    },
    teste: 'interface.spec.mjs', filtro: 'averbacao-de-construcao barra e largura em 320 px, fonte 100%', motivo: /corte da barra/,
  },
  {
    nome: 'dados-no-link', erro: 'o link do WhatsApp leva as respostas',
    mudar: d => trocar(js(d), 'aviso.textContent = \'\';\n      atualizar();\n    });\n    // O navegador rola', 'aviso.textContent = \'\';\n      atualizar();\n      form.querySelector(\'a[href*="wa.me"]\').href += encodeURIComponent(resumo());\n    });\n    // O navegador rola'),
    teste: 'triagem.spec.mjs', filtro: 'inventario fluxo completo, celular', motivo: /só a saudação pública/,
  },
  {
    nome: 'script-obrigatorio', erro: 'o conteúdo do FAQ some se site.js não carregar',
    mudar: d => fs.appendFileSync(css(d), '\n  .faq-resposta { display:none; }\n'),
    teste: 'falhas-simuladas.spec.mjs', filtro: 'só site.js bloqueado inventario', motivo: /toBeVisible/,
  },
  {
    nome: 'conversao-confirmada', erro: 'a tentativa vira contato confirmado no navegador',
    mudar: d => { trocar(js(d), "clique_instagram: ['posicao'], ", "clique_instagram: ['posicao'], contato_confirmado: [], "); trocar(js(d), "medir('whatsapp_tentativa', campos);", "medir('whatsapp_tentativa', campos); medir('contato_confirmado', campos);"); },
    teste: 'medicao.spec.mjs', filtro: 'eventos de inventario', motivo: /contato_confirmado/,
  },
];

function playwright(dir, porta, teste, filtro) {
  return new Promise(ok => {
    const cli = path.join(RAIZ, 'node_modules', '@playwright', 'test', 'cli.js');
    const f = spawn(process.execPath, [cli, 'test', teste, '--project=comportamento', '--workers=1', '-g', filtro.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$|:)'], {
      cwd: RAIZ, env: { ...process.env, RAIZ_TESTADA: dir, PORTA_TESTES: String(porta), PLAYWRIGHT_JSON_OUTPUT_NAME: '' },
    });
    let saida = '', erros = '';
    f.stdout.on('data', b => { saida += b; }); f.stderr.on('data', b => { erros += b; });
    f.on('close', () => {
      const i = saida.indexOf('{\n');
      let r; try { r = JSON.parse(saida.slice(i)); } catch { return ok({ passou: 0, falhou: 0, mensagens: saida + erros }); }
      const mensagens = [], anda = s => { (s.suites ?? []).forEach(anda); (s.specs ?? []).forEach(e => e.tests.forEach(t => t.results.forEach(x => (x.errors ?? []).forEach(m => mensagens.push(m.message))))); };
      r.suites.forEach(anda); r.errors?.forEach(e => mensagens.push(e.message));
      // eslint-disable-next-line no-control-regex
      ok({ passou: r.stats.expected, falhou: r.stats.unexpected, mensagens: mensagens.join('\n').replace(/\x1b\[[0-9;]*m/g, '') });
    });
  });
}

const atual = copiar('prova-atual');
if (!rodar('build.mjs', atual).ok) throw new Error('o build atual falhou');
let ruins = 0;
const fila = PROVAS.map((p, i) => ({ ...p, porta: 8800 + i * 2 })), relato = [];
async function executar(p) {
  const dir = copiar('prova-' + p.nome);
  p.mudar(dir);
  const build = rodar('build.mjs', dir);
  if (!build.ok) throw new Error(build.saida);
  const antes = await playwright(atual, p.porta, p.teste, p.filtro), depois = await playwright(dir, p.porta + 1, p.teste, p.filtro);
  const ok = antes.passou === 1 && antes.falhou === 0 && depois.falhou === 1 && depois.passou === 0 && p.motivo.test(depois.mensagens);
  if (!ok) ruins++;
  const linha = depois.mensagens.split('\n').find(l => p.motivo.test(l))?.trim().slice(0, 170);
  relato.push({ prova: p.nome, erro: p.erro, teste: `${p.teste}: ${p.filtro}`, atual: antes.passou === 1 ? 'passou' : 'NÃO PASSOU', comErro: depois.falhou === 1 ? 'reprovou' : 'NÃO DETECTOU', motivo: linha });
  console.log(`${ok ? 'ok   ' : 'RUIM '} ${p.nome}: ${p.erro}\n      ${p.teste} › ${p.filtro}\n      versão atual: ${relato.at(-1).atual}; com o erro: ${relato.at(-1).comErro}${linha ? `\n      motivo: ${linha}` : ''}`);
  if (!ok) console.log((antes.mensagens + '\n---\n' + depois.mensagens).slice(0, 1500));
  else fs.rmSync(dir, { recursive: true, force: true });
}
await Promise.all([0, 1].map(async () => { while (fila.length) await executar(fila.shift()); }));
if (!ruins) fs.rmSync(atual, { recursive: true, force: true });
fs.writeFileSync(path.join(RAIZ, '.testes', 'provas.json'), JSON.stringify(relato, null, 2));
console.log(ruins ? `${ruins} prova(s) sem efeito: o teste não detecta o erro que deveria` : `${PROVAS.length} provas: todos os erros propositais foram detectados`);
process.exit(ruins ? 1 : 0);
