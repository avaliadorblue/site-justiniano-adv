// Um adaptador por provedor de e-mail, escolhido em EMAIL_MARKETING_PROVIDER
import type { Atribuicao } from '../src/compartilhado/regras.ts';
import type { Env } from './util.ts';

export interface Contato { email: string; nome: string; tags: string[]; atribuicao: Atribuicao }
export type Provedor = (c: Contato, env: Env) => Promise<void>;
export class ErroProvedor extends Error {
  situacao: number | string;
  constructor(situacao: number | string) { super(`provedor: ${situacao}`); this.situacao = situacao; }
}

async function chamar(url: string, metodo: string, cabecalhos: Record<string, string>, corpo: unknown, aceita: (r: Response) => boolean | Promise<boolean> = () => false): Promise<Record<string, unknown>> {
  let r: Response;
  try { r = await fetch(url, { method: metodo, headers: { 'content-type': 'application/json', accept: 'application/json', ...cabecalhos }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8_000) }); }
  catch (e) { throw new ErroProvedor(e instanceof Error ? e.name : 'rede'); }
  if (!r.ok && !(await aceita(r.clone()))) throw new ErroProvedor(r.status);
  return (await r.json().catch(() => ({}))) as Record<string, unknown>;
}
/** { PRIMEIRA_UTM_SOURCE: 'google', ULTIMA_GCLID: '...' } */
const origem = (a: Atribuicao): Record<string, string> =>
  Object.fromEntries((['primeira', 'ultima'] as const).flatMap(t => Object.entries(a[t]).map(([k, v]) => [`${t}_${k}`.toUpperCase(), v])));

const brevo: Provedor = async (c, env) => {
  // Atributos precisam existir na conta (TRACKING_SETUP.md, seção 6)
  await chamar('https://api.brevo.com/v3/contacts', 'POST', { 'api-key': env.EMAIL_MARKETING_API_KEY! },
    { email: c.email, listIds: [Number(env.EMAIL_MARKETING_LIST_ID)], updateEnabled: true, attributes: { ...(c.nome && { NOME: c.nome }), INTERESSES: c.tags.join(', '), ...origem(c.atribuicao) } });
};
const mailchimp: Provedor = async (c, env) => {
  const regiao = env.EMAIL_MARKETING_API_KEY!.split('-').at(-1);
  if (!regiao || !/^[a-z]{2}\d+$/.test(regiao)) throw new ErroProvedor('chave');
  // "pending": o Mailchimp envia o e-mail de confirmação antes de inscrever
  const curto = { utm_source: 'SRC', utm_medium: 'MED', utm_campaign: 'CAMP', utm_term: 'TERM', utm_content: 'CONT', gclid: 'GCLID', fbclid: 'FBCLID' } as const;
  const campos = Object.fromEntries((['primeira', 'ultima'] as const).flatMap(t => Object.entries(c.atribuicao[t]).map(([k, v]) => [(t === 'primeira' ? 'P_' : 'U_') + curto[k as keyof typeof curto], v])));
  await chamar(`https://${regiao}.api.mailchimp.com/3.0/lists/${encodeURIComponent(env.EMAIL_MARKETING_LIST_ID!)}/members?skip_merge_validation=true`, 'POST',
    { authorization: 'Basic ' + btoa('site:' + env.EMAIL_MARKETING_API_KEY!) },
    { email_address: c.email, status: 'pending', tags: c.tags, merge_fields: { ...(c.nome && { FNAME: c.nome }), ...campos } },
    async r => r.status === 400 && ((await r.json().catch(() => ({}))) as { title?: string }).title === 'Member Exists');
};
const activecampaign: Provedor = async (c, env) => {
  const base = (env.EMAIL_MARKETING_API_URL ?? '').replace(/\/+$/, ''), h = { 'api-token': env.EMAIL_MARKETING_API_KEY! };
  if (!/^https:\/\/[\w-]+\.api-us\d+\.com$/.test(base)) throw new ErroProvedor('url');
  const r = await chamar(`${base}/api/3/contact/sync`, 'POST', h, { contact: { email: c.email, firstName: c.nome } });
  const contato = Number((r.contact as { id?: string } | undefined)?.id);
  if (!contato) throw new ErroProvedor('contato');
  await chamar(`${base}/api/3/contactLists`, 'POST', h, { contactList: { list: Number(env.EMAIL_MARKETING_LIST_ID), contact: contato, status: 1 } });
  // Tags e campos do ActiveCampaign exigem IDs de cada conta: interesse e origem vão em uma nota do contato
  const nota = [`Interesses: ${c.tags.join(', ')}`, ...Object.entries(origem(c.atribuicao)).map(([k, v]) => `${k}: ${v}`)].join('\n');
  await chamar(`${base}/api/3/notes`, 'POST', h, { note: { note: nota, relid: contato, reltype: 'Subscriber' } });
};
const resend: Provedor = async (c, env) => {
  const h = { authorization: `Bearer ${env.EMAIL_MARKETING_API_KEY!}` };
  await chamar('https://api.resend.com/contacts', 'POST', h, { email: c.email, first_name: c.nome, unsubscribed: false }, r => r.status === 409);
  // LIST_ID é o ID do segmento. O Resend não recebe interesse nem UTMs por aqui
  await chamar(`https://api.resend.com/contacts/${encodeURIComponent(c.email)}/segments/${encodeURIComponent(env.EMAIL_MARKETING_LIST_ID!)}`, 'POST', h, {});
};
const PROVEDORES: Record<string, Provedor> = { brevo, mailchimp, activecampaign, resend };
export function provedorDe(env: Env): Provedor | null {
  const p = Object.hasOwn(PROVEDORES, env.EMAIL_MARKETING_PROVIDER ?? '') ? PROVEDORES[env.EMAIL_MARKETING_PROVIDER!]! : null;
  return p && env.EMAIL_MARKETING_API_KEY && env.EMAIL_MARKETING_LIST_ID ? p : null;
}
