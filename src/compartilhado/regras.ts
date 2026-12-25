// Regras usadas no navegador e no Worker

/** Páginas em que Pixel, CAPI e personalização de anúncios nunca rodam, mesmo com aceite.
    Inventário: o Google trata serviços ligados a luto como categoria sensível e proíbe públicos próprios. */
export const PAGINAS_SEM_MARKETING: readonly string[] = ['inventario'];

export const CAMPOS_ORIGEM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'] as const;
export type CampoOrigem = (typeof CAMPOS_ORIGEM)[number];
export type Origem = Partial<Record<CampoOrigem, string>>;
export interface Atribuicao { primeira: Origem; ultima: Origem }

/** Aceita só os campos conhecidos, sem caracteres de controle, com tamanho limitado. */
export function limparOrigem(bruto: unknown): Origem {
  const saida: Origem = {};
  if (!bruto || typeof bruto !== 'object') return saida;
  for (const campo of CAMPOS_ORIGEM) {
    const valor = (bruto as Record<string, unknown>)[campo];
    if (typeof valor !== 'string') continue;
    const limpo = valor.replace(/[^\p{L}\p{N} _.,:+|~-]/gu, '').trim().slice(0, campo.endsWith('clid') ? 500 : 100);
    if (limpo) saida[campo] = limpo;
  }
  return saida;
}

export const EMAIL = /^[^\s@<>"(),;:\\[\]]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/i;
export const EVENT_ID = /^[\w-]{16,64}$/;
export const TEMAS = ['usucapiao', 'regularizacao', 'adjudicacao', 'inventario', 'construcao', 'area', 'loteamento', 'rural', 'compra', 'cartorio'] as const;

export async function sha256(texto: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
export const normalizarEmail = (v: string): string => v.trim().toLowerCase();
/** Telefone só com dígitos e código do país, sem zeros à esquerda */
export function normalizarTelefone(v: string): string {
  const n = v.replace(/\D/g, '').replace(/^0+/, '');
  return n.length === 10 || n.length === 11 ? '55' + n : n;
}
