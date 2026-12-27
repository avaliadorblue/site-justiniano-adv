// Situação do aviso de privacidade, lida da primeira linha de src/paginas/privacidade.html. Uma só regra para build, verificador e guarda
import fs from 'node:fs';
import path from 'node:path';

export const INICIO = /^<!--pagina (.*)-->\r?\n/;
/** Marcas de minuta e campos por preencher: nenhuma pode sobrar em uma versão aprovada */
export const RESIDUO = /sem aprovação final|Minuta em revisão|Minuta de|id="minuta"|data-pendente|a confirmar|preencher|noindex/i;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Data ISO real e não futura, por extenso em português. "erro" recebe a mensagem e interrompe. */
function porExtenso(valor, campo, agora, erro) {
  const data = typeof valor === 'string' && ISO.test(valor) ? new Date(valor + 'T00:00:00Z') : new Date(NaN);
  // Ida e volta em UTC: 2026-02-30 viraria 2 de março e é recusada
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor) erro(`"${campo}" inválida: ${JSON.stringify(valor)}. Use uma data real, AAAA-MM-DD, ou null`);
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
  if (valor > hoje) erro(`"${campo}" no futuro: ${valor}`);
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(data);
}

/** Linha de revisão jurídica de um tema, ou '' sem revisão registrada. Vem de "revisao" na primeira linha da página e de REVISAO-EDITORIAL.md. */
export function linhaRevisao({ revisao } = {}, arq = 'página', agora = new Date()) {
  if (revisao === undefined) return '';
  const erro = m => { throw new Error(`${arq}: ${m}`); };
  if (typeof revisao?.revisor !== 'string' || !/^[\p{L}.' -]{5,80}$/u.test(revisao.revisor.trim())) erro('"revisao" exige "revisor" com o nome de quem revisou');
  return `<p class="mt-4 text-sm">Revisão jurídica: <time datetime="${revisao.data}">${porExtenso(revisao.data, 'revisao.data', agora, erro)}</time>, por ${revisao.revisor.trim()}.</p>`;
}

/** Confere o metadado. Aprovação exige data ISO real e não futura; minuta pode ficar sem data (null). */
export function lerPolitica({ situacao, dataRevisao = null } = {}, agora = new Date()) {
  const erro = m => { throw new Error(`privacidade.html: ${m}`); };
  if (situacao !== 'minuta' && situacao !== 'aprovada') erro(`"situacao" deve ser "minuta" ou "aprovada", e está ${JSON.stringify(situacao) ?? 'ausente'}`);
  const aprovada = situacao === 'aprovada';
  if (dataRevisao === null) {
    if (aprovada) erro('versão aprovada exige "dataRevisao" confirmada, no formato AAAA-MM-DD');
    return { aprovada, versao: 'Minuta em revisão, sem aprovação final.' };
  }
  const dataBR = porExtenso(dataRevisao, 'dataRevisao', agora, erro);
  return { aprovada, versao: aprovada ? `Aviso de privacidade revisado em ${dataBR}.` : `Minuta de ${dataBR}, sem aprovação final.` };
}

/** Lê o metadado do arquivo. O JSON é analisado: espaços e ordem das chaves não importam. */
export function politicaDoSite(raiz) {
  const linha = fs.readFileSync(path.join(raiz, 'src', 'paginas', 'privacidade.html'), 'utf8').match(INICIO)?.[1];
  let dados; try { dados = JSON.parse(linha); } catch { throw new Error('privacidade.html: primeira linha sem <!--pagina {...}--> válido'); }
  return lerPolitica(dados);
}
