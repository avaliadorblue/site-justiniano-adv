export interface Limitador { limit(o: { key: string }): Promise<{ success: boolean }> }
/** Variáveis e segredos do Worker. Todos opcionais: sem eles, o endpoint correspondente fica desligado. */
export interface Env {
  PUBLIC_META_PIXEL_ID?: string;
  META_CAPI_ACCESS_TOKEN?: string;
  META_CAPI_TEST_EVENT_CODE?: string;
  META_GRAPH_VERSION?: string;
  EMAIL_MARKETING_PROVIDER?: string;
  EMAIL_MARKETING_API_KEY?: string;
  EMAIL_MARKETING_LIST_ID?: string;
  EMAIL_MARKETING_API_URL?: string;
  LIMITE?: Limitador;
}
export const json = (status: number, corpo?: object): Response =>
  new Response(corpo ? JSON.stringify(corpo) : null, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(corpo && { 'content-type': 'application/json; charset=utf-8' }) } });

const MAXIMO = 8_192;
/** Aceita só POST em JSON, do próprio site, pequeno e dentro do limite por IP. Devolve o corpo ou a recusa. */
export async function receber(req: Request, env: Env): Promise<Record<string, unknown> | Response> {
  if (req.method !== 'POST') return json(405, { erro: 'metodo' });
  if (req.headers.get('origin') !== new URL(req.url).origin) return json(403, { erro: 'origem' });
  if (!/^application\/json\b/i.test(req.headers.get('content-type') ?? '')) return json(415, { erro: 'formato' });
  if (Number(req.headers.get('content-length') ?? 0) > MAXIMO) return json(413, { erro: 'tamanho' });
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  if (env.LIMITE && !(await env.LIMITE.limit({ key: `${new URL(req.url).pathname}:${ip}` })).success) return json(429, { erro: 'limite' });
  const texto = await req.text();
  if (texto.length > MAXIMO) return json(413, { erro: 'tamanho' });
  try {
    const c: unknown = JSON.parse(texto);
    if (c && typeof c === 'object' && !Array.isArray(c)) return c as Record<string, unknown>;
  } catch { /* cai na recusa */ }
  return json(400, { erro: 'json' });
}
export const texto = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\p{Cc}/gu, ' ').trim().slice(0, max) : '');
/** Registra a falha sem dados pessoais e sem a resposta do provedor */
export const falha = (onde: string, motivo: string | number): void => console.error(JSON.stringify({ onde, motivo }));
