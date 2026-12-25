// Escolha do visitante: necessários (sempre), analytics e marketing. Sem escolha, tudo negado.
export interface Escolha { analytics: boolean; marketing: boolean }
export const NEGADO: Escolha = { analytics: false, marketing: false };
const CHAVE = 'justiniano:consentimento';

let atual: Escolha | null = null;
let versao = '';
type Ouvinte = (nova: Escolha | null, anterior: Escolha) => void;
const ouvintes: Ouvinte[] = [];

function ler(): Escolha | null {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as (Escolha & { versao: string }) | null;
    return g && g.versao === versao && typeof g.analytics === 'boolean' && typeof g.marketing === 'boolean' ? { analytics: g.analytics, marketing: g.marketing } : null;
  } catch { return null; }
}
function mudar(nova: Escolha | null): void {
  const anterior = atual ?? NEGADO;
  atual = nova;
  ouvintes.forEach(f => f(nova, anterior));
}
export function iniciarConsentimento(v: string): void {
  versao = v;
  atual = ler();
  window.addEventListener('storage', e => {        // a escolha feita em outra aba vale aqui também
    if (e.key !== CHAVE && e.key !== null) return;
    const nova = ler();
    if (JSON.stringify(nova) !== JSON.stringify(atual)) mudar(nova);
  });
}
export const escolhida = (): boolean => atual !== null;
export const escolha = (): Escolha => atual ?? NEGADO;
export const aoMudar = (f: Ouvinte): void => { ouvintes.push(f); };
export function decidir(nova: Escolha): void {
  try { localStorage.setItem(CHAVE, JSON.stringify({ versao, ...nova, data: new Date().toISOString().slice(0, 10) })); } catch { /* vale só nesta página */ }
  mudar(nova);
}
