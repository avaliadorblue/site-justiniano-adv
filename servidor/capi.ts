// API de Conversões da Meta. O mesmo event_id do Pixel permite à Meta descartar a cópia.
import { EVENT_ID, PAGINAS_SEM_MARKETING, normalizarEmail, normalizarTelefone, sha256 } from '../src/compartilhado/regras.ts';
import { falha, json, receber, texto, type Env } from './util.ts';

/** Este site não vende: sem Purchase. Para incluir um evento, acrescente-o aqui e em tracking.ts */
export const EVENTOS_CAPI: readonly string[] = ['Lead'];
export interface Pessoa { email?: string; telefone?: string; nome?: string }
export interface Conversao { evento: string; id: string; pagina: string; dados: Record<string, string>; fbp?: string; fbc?: string; pessoa?: Pessoa }

/** SHA-256 dos dados normalizados conforme a Meta. Campos vazios não são enviados. */
export async function pessoaEmHash(p: Pessoa): Promise<Record<string, string[]>> {
  const nomes = (p.nome ?? '').toLowerCase().replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/).filter(Boolean);
  const campos = { em: p.email && normalizarEmail(p.email), ph: p.telefone && normalizarTelefone(p.telefone), fn: nomes[0], ln: nomes.length > 1 ? nomes.at(-1) : '' };
  const saida: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(campos)) if (v) saida[k] = [await sha256(v)];
  return saida;
}
export async function enviarCapi(req: Request, env: Env, c: Conversao): Promise<boolean> {
  if (!env.PUBLIC_META_PIXEL_ID || !env.META_CAPI_ACCESS_TOKEN || PAGINAS_SEM_MARKETING.includes(c.pagina)) return false;
  const url = new URL(req.url), ip = req.headers.get('cf-connecting-ip'), navegador = req.headers.get('user-agent');
  const corpo = {
    data: [{
      event_name: c.evento, event_time: Math.floor(Date.now() / 1000), event_id: c.id, action_source: 'website',
      event_source_url: url.origin + (c.pagina === 'index' ? '/' : '/' + c.pagina),
      user_data: { ...(ip && { client_ip_address: ip }), ...(navegador && { client_user_agent: navegador }), ...(c.fbp && { fbp: c.fbp }), ...(c.fbc && { fbc: c.fbc }), ...(await pessoaEmHash(c.pessoa ?? {})) },
      custom_data: c.dados,
    }],
    access_token: env.META_CAPI_ACCESS_TOKEN,       // no corpo, para não aparecer em registros de endereço
    ...(env.META_CAPI_TEST_EVENT_CODE && { test_event_code: env.META_CAPI_TEST_EVENT_CODE }),
  };
  try {
    const r = await fetch(`https://graph.facebook.com/${env.META_GRAPH_VERSION || 'v26.0'}/${env.PUBLIC_META_PIXEL_ID}/events`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8_000),
    });
    if (!r.ok) falha('meta-capi', r.status);
    return r.ok;
  } catch (e) { falha('meta-capi', e instanceof Error ? e.name : 'erro'); return false; }
}
const FB = /^fb\.\d\.\d{10,14}\.[\w-]{1,500}$/;
export const idFb = (v: unknown): string | undefined => (typeof v === 'string' && FB.test(v) ? v : undefined);
export const slug = (v: unknown): string => (typeof v === 'string' && /^[a-z0-9_-]{1,60}$/.test(v) ? v : '');

export async function rotaCapi(req: Request, env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>): Promise<Response> {
  const c = await receber(req, env);
  if (c instanceof Response) return c;
  if (c.consentimento_marketing !== true) return json(403, { erro: 'consentimento' });
  const id = texto(c.event_id, 64), pagina = slug(c.pagina), evento = texto(c.event_name, 40);
  if (!EVENTOS_CAPI.includes(evento) || !EVENT_ID.test(id) || !pagina) return json(400, { erro: 'evento' });
  if (!env.PUBLIC_META_PIXEL_ID || !env.META_CAPI_ACCESS_TOKEN) return json(204); // desligado
  const d = (c.custom_data ?? {}) as Record<string, unknown>, dados: Record<string, string> = {};
  for (const k of ['method', 'lead_status', 'posicao']) { const v = slug(d[k]); if (v) dados[k] = v; }
  ctx.waitUntil(enviarCapi(req, env, { evento, id, pagina, dados, fbp: idFb(c.fbp), fbc: idFb(c.fbc) }));
  return json(202, { ok: true });
}
