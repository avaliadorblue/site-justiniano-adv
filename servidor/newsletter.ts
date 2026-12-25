import { EMAIL, EVENT_ID, TEMAS, limparOrigem, normalizarEmail } from '../src/compartilhado/regras.ts';
import { enviarCapi, idFb, slug } from './capi.ts';
import { ErroProvedor, provedorDe } from './provedores.ts';
import { falha, json, receber, texto, type Env } from './util.ts';

export async function rotaNewsletter(req: Request, env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>): Promise<Response> {
  const c = await receber(req, env);
  if (c instanceof Response) return c;
  // Anti-robô: campo invisível preenchido ou envio em menos de 2 segundos
  if (texto(c.site_url, 200) || !(typeof c.ms === 'number' && c.ms >= 2_000)) return json(400, { erro: 'invalido' });
  const email = normalizarEmail(texto(c.email, 254)), id = texto(c.event_id, 64), pagina = slug(c.pagina);
  if (!EMAIL.test(email) || !EVENT_ID.test(id) || !pagina) return json(400, { erro: 'invalido' });
  if (c.aceite !== true) return json(400, { erro: 'aceite' });
  const enviar = provedorDe(env);
  if (!enviar) return json(503, { erro: 'desligado' });
  const nome = texto(c.nome, 80), tema = (TEMAS as readonly unknown[]).includes(c.tema) ? (c.tema as string) : '';
  const a = (c.atribuicao ?? {}) as Record<string, unknown>;
  try { await enviar({ email, nome, tags: ['site', ...(tema ? [tema] : [])], atribuicao: { primeira: limparOrigem(a.primeira), ultima: limparOrigem(a.ultima) } }, env); }
  catch (e) { falha('newsletter', e instanceof ErroProvedor ? e.situacao : 'erro'); return json(502, { erro: 'provedor' }); }
  // Só depois da confirmação do provedor, e só com aceite de marketing
  if (c.consentimento_marketing === true) ctx.waitUntil(enviarCapi(req, env, { evento: 'Lead', id, pagina, dados: { method: 'newsletter', lead_status: 'cadastro_confirmado' }, fbp: idFb(c.fbp), fbc: idFb(c.fbc), pessoa: { email, nome } }));
  return json(200, { ok: true });
}
