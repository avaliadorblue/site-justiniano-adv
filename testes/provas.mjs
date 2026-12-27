// Prova de que os testes detectam regressões: reintroduz erros antigos em cópias e exige que o teste certo falhe,
// pelo motivo certo. Antes, exige que os mesmos testes passem na versão atual. Uso: npm run test:provas
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { RAIZ, copiar, rodar, trocar } from './apoio/copia.mjs';

const js = d => path.join(d, 'src', 'site.js'), css = d => path.join(d, 'src', 'parciais', 'estilos-comuns.css');
const PROVAS = [
  {
    nome: 'rascunho-no-historico', erro: 'voltar ou recarregar traz de volta o texto editado',
    mudar: d => trocar(path.join(d, 'src', 'parciais', 'editor.html'), ' autocomplete="off"', ''),
    teste: 'contato.spec.mjs', filtro: 'inventario sair, voltar e recarregar', motivo: /restaurada pelo histórico/,
  },
  {
    nome: 'atalho-direto', erro: 'atalho abre o WhatsApp sem passar pelo aviso',
    mudar: d => trocar(path.join(d, 'src', 'parciais', 'contato-rapido.html'), '<a href="{{CONTATO}}" class="border-white text-white">', '<a href="{{WA}}" class="border-white text-white">'),
    teste: 'contato.spec.mjs', filtro: 'inventario: atalhos passam pelo aviso', motivo: /atalho sem passar pelo aviso/,
  },
  {
    nome: 'barra-cortada', erro: 'barra antiga, com colunas fixas e texto sem quebra, corta a 320 px',
    mudar: d => {
      trocar(css(d), 'grid-template-columns:repeat(auto-fit, minmax(min(100%, 8.25rem), 1fr))', 'grid-template-columns:3fr 2fr');
      trocar(css(d), 'gap:.4em; min-width:0; min-height:44px;', 'gap:.4em; min-width:auto; white-space:nowrap; min-height:44px;');
      trocar(path.join(d, 'src', 'parciais', 'contato-rapido.html'), '>Ligar</a>', '>Verificar Minha Obra</a>');
    },
    teste: 'interface.spec.mjs', filtro: 'averbacao-de-construcao barra e largura em 320 px, fonte 100%', motivo: /corte da barra/,
  },
  {
    nome: 'dados-no-link', erro: 'o link do WhatsApp leva as respostas',
    mudar: d => trocar(js(d), 'await navigator.clipboard.writeText(campo.value);', 'await navigator.clipboard.writeText(campo.value); document.querySelector(\'#contato-direto a[href*="wa.me"]\').href += "?text=" + encodeURIComponent(campo.value);'),
    teste: 'contato.spec.mjs', filtro: 'inventario fluxo completo, celular', motivo: /sem consulta/,
  },
  {
    nome: 'mapa-sem-clique', erro: 'o mapa do Google carrega sozinho',
    mudar: d => trocar(js(d), 'exibir.hidden = false;', 'exibir.hidden = false; exibir.click();'),
    teste: 'localizacao.spec.mjs', filtro: '404: um mapa, só depois do clique, e um convite para avaliar', motivo: /toBeVisible|nenhum quadro antes/,
  },
  {
    nome: 'edicao-desfeita', erro: 'a mensagem apagada volta sozinha',
    mudar: d => trocar(js(d), "estado.textContent = 'Digite uma mensagem ou restaure o texto original.';", "campo.value = campo.defaultValue; estado.textContent = 'Digite uma mensagem ou restaure o texto original.';"),
    teste: 'contato.spec.mjs', filtro: 'inventario fluxo completo, computador', motivo: /texto apagado não volta sozinho/,
  },
  {
    nome: 'script-obrigatorio', erro: 'o conteúdo do FAQ some se site.js não carregar',
    mudar: d => fs.appendFileSync(css(d), '\n  .faq-resposta { display:none; }\n'),
    teste: 'falhas-simuladas.spec.mjs', filtro: 'só site.js bloqueado inventario', motivo: /toBeVisible/,
  },
  {
    nome: 'evento-duplicado', erro: 'um toque no WhatsApp gera duas intenções de contato',
    mudar: d => trocar(js(d), "sinalizar('whatsapp', a, e.timeStamp); avisarWhatsapp();", "sinalizar('whatsapp', a, e.timeStamp); ultimoLink = null; sinalizar('whatsapp', a, e.timeStamp); avisarWhatsapp();"),
    teste: 'medicao.spec.mjs', filtro: 'eventos de inventario', motivo: /toEqual|whatsapp contato_direto/,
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
