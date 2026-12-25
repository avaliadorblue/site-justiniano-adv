// UTMs e identificadores de clique: primeiro toque (localStorage, 90 dias) e último toque (sessionStorage).
// Antes do aceite, os valores do endereço ficam só na memória da página. gclid e fbclid exigem aceite de marketing.
import { CAMPOS_ORIGEM, limparOrigem, type Atribuicao, type Origem } from '../compartilhado/regras.ts';
import { aoMudar, escolha } from './consentimento.ts';

const CHAVE = 'justiniano:origem', DIAS = 90;
const doEndereco: Origem = limparOrigem(Object.fromEntries(new URLSearchParams(location.search)));

function ler(area: Storage): Origem {
  try {
    const g = JSON.parse(area.getItem(CHAVE) ?? 'null') as { em: number; origem: unknown } | null;
    return g && Date.now() - g.em < DIAS * 864e5 ? limparOrigem(g.origem) : {};
  } catch { return {}; }
}
const vazia = (o: Origem): boolean => Object.keys(o).length === 0;
function permitida(o: Origem): Origem {
  if (escolha().marketing) return o;
  const { gclid: _g, fbclid: _f, ...utms } = o;
  return utms;
}
function guardar(): void {
  try {
    if (!escolha().analytics && !escolha().marketing) { localStorage.removeItem(CHAVE); sessionStorage.removeItem(CHAVE); return; }
    const nova = permitida(doEndereco), g = (o: Origem) => JSON.stringify({ em: Date.now(), origem: o });
    if (!vazia(nova)) {
      if (vazia(ler(localStorage))) localStorage.setItem(CHAVE, g(nova));
      sessionStorage.setItem(CHAVE, g(nova));
    }
    if (!escolha().marketing) for (const area of [localStorage, sessionStorage]) { const o = ler(area); if (o.gclid || o.fbclid) area.setItem(CHAVE, g(permitida(o))); }
  } catch { /* sem armazenamento: vale a memória da página */ }
}
export function iniciarAtribuicao(): void { guardar(); aoMudar(guardar); }
export function atribuicao(): Atribuicao {
  const agora = permitida(doEndereco);
  let primeira: Origem = {}, ultima: Origem = {};
  try { primeira = permitida(ler(localStorage)); ultima = permitida(ler(sessionStorage)); } catch { /* bloqueado */ }
  if (!vazia(agora)) ultima = agora;
  return { primeira: vazia(primeira) ? ultima : primeira, ultima };
}
/** Endereço sem parâmetros desconhecidos, que poderiam conter dados pessoais, e sem gclid e fbclid antes do aceite de marketing */
export function enderecoLimpo(): string {
  const q = new URLSearchParams(permitida(doEndereco) as Record<string, string>).toString();
  return location.origin + location.pathname + (q ? '?' + q : '');
}
/** Preenche os campos ocultos "primeira_utm_source", "ultima_utm_source"... */
export function preencherOcultos(form: HTMLFormElement): void {
  const a = atribuicao();
  for (const toque of ['primeira', 'ultima'] as const) for (const campo of CAMPOS_ORIGEM) {
    const nome = `${toque}_${campo}`;
    let i = form.querySelector<HTMLInputElement>(`input[name="${nome}"]`);
    if (!i) { i = document.createElement('input'); i.type = 'hidden'; i.name = nome; form.appendChild(i); }
    i.value = a[toque][campo] ?? '';
  }
}
