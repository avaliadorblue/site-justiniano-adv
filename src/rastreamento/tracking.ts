// Ponto único de medição: um evento do site vira, no máximo, um evento em cada plataforma.
import { PAGINAS_SEM_MARKETING } from '../compartilhado/regras.ts';
import { pagina, paginaMedida, type Config } from './config.ts';
import { aoMudar, escolha, escolhida } from './consentimento.ts';
import { atribuicao, enderecoLimpo } from './atribuicao.ts';
import { consentirGoogle, conversaoAds, eventoGoogle, googleLigado, ligarGoogle, remarketingGoogle, type Parametros } from './google.ts';
import { eventoMeta, idsMeta, ligarMeta, metaLigada, revogarMeta } from './meta.ts';

export type Evento = 'page_view' | 'view_content' | 'generate_lead' | 'scroll_50' | 'scroll_90' | 'tempo_60s';
interface Destino { google: string; meta: string; padrao: boolean }
const MAPA: Record<Evento, Destino> = {
  page_view: { google: 'page_view', meta: 'PageView', padrao: true },
  view_content: { google: 'view_item', meta: 'ViewContent', padrao: true },
  generate_lead: { google: 'generate_lead', meta: 'Lead', padrao: true },
  scroll_50: { google: 'scroll_50', meta: 'Scroll50', padrao: false },
  scroll_90: { google: 'scroll_90', meta: 'Scroll90', padrao: false },
  tempo_60s: { google: 'tempo_60s', meta: 'Tempo60s', padrao: false },
};
export interface Lead { metodo: 'whatsapp' | 'telefone' | 'newsletter'; situacao: 'tentativa' | 'cadastro_confirmado'; posicao?: string }

let cfg: Config;
/** Eventos da visita (página, rolagem, tempo): repassados uma vez a uma plataforma ligada depois. Cliques nunca são retroativos. */
const daVisita: { evento: Evento; p: Parametros; id: string }[] = [];
export const novoId = (): string => crypto.randomUUID();
const area = (): string => document.body.dataset.area ?? '';

function paraGoogle(e: Evento, p: Parametros, usuario?: Parametros): void {
  const { content_name, content_ids, content_category, ...resto } = p;
  eventoGoogle(MAPA[e].google, e === 'view_content' ? { items: [{ item_id: pagina, item_name: content_name, item_category: content_category }] } : resto, usuario);
}
function disparar(evento: Evento, p: Parametros, id: string, usuario?: Parametros): void {
  const partes = [() => paraGoogle(evento, p, usuario), () => eventoMeta(MAPA[evento].meta, p, id, MAPA[evento].padrao)];
  for (const f of partes) try { f(); } catch { /* uma plataforma não afeta a outra nem o contato */ }
}
function visita(evento: Evento, p: Parametros = {}): void {
  const id = novoId();
  daVisita.push({ evento, p, id });
  disparar(evento, p, id);
}
/** Liga o que a escolha permite e repassa a visita só para quem acabou de ser ligado */
function aplicar(): void {
  const e = escolha(), marketing = e.marketing && !PAGINAS_SEM_MARKETING.includes(pagina);
  const google = !googleLigado() && (cfg.modo === 'avancado' || e.analytics || e.marketing);
  if (google) { ligarGoogle(cfg, e, escolhida()); daVisita.forEach(v => paraGoogle(v.evento, v.p)); }
  if (marketing) remarketingUmaVez();
  if (cfg.pixel && marketing && !metaLigada()) { ligarMeta(cfg.pixel); daVisita.forEach(v => eventoMeta(MAPA[v.evento].meta, v.p, v.id, MAPA[v.evento].padrao)); }
}
let remarketing = false;
function remarketingUmaVez(): void { if (!remarketing) { remarketing = true; remarketingGoogle(); } }

export function registrarLead(l: Lead, id = novoId(), usuario?: Parametros): void {
  const p: Parametros = { method: l.metodo, lead_status: l.situacao, ...(l.posicao && { posicao: l.posicao }) };
  disparar('generate_lead', { ...p, event_id: id }, id, usuario);
  if (escolha().marketing || cfg.modo === 'avancado') conversaoAds(id, usuario);
  // O cadastro é enviado à Meta pelo próprio endpoint da newsletter; aqui, só os cliques
  if (metaLigada() && l.metodo !== 'newsletter') {
    void fetch('/api/tracking/meta-capi', {
      method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event_name: 'Lead', event_id: id, pagina, consentimento_marketing: true, custom_data: p, ...idsMeta(atribuicao().ultima.fbclid) }),
    }).catch(() => { /* sem efeito no contato */ });
  }
}

function engajamento(): void {
  const feitos = new Set<number>();
  const medir = () => {
    const total = document.documentElement.scrollHeight - innerHeight;
    if (total <= 0) return;
    for (const m of [50, 90] as const) if (!feitos.has(m) && scrollY / total * 100 >= m) { feitos.add(m); visita(`scroll_${m}`); }
    if (feitos.size === 2) removeEventListener('scroll', medir);
  };
  addEventListener('scroll', medir, { passive: true });
  let segundos = 0;                                // só conta com a aba à vista
  const relogio = setInterval(() => { if (!document.hidden && ++segundos === 60) { clearInterval(relogio); visita('tempo_60s'); } }, 1000);
}
export function iniciarTracking(c: Config): void {
  cfg = c;
  if (!paginaMedida) return;
  aplicar();
  const abrirPagina = () => {
    visita('page_view', { page_title: document.title, page_location: enderecoLimpo() });
    if (document.body.dataset.tipo === 'tema') visita('view_content', { content_name: area(), content_ids: [pagina], content_category: 'direito_imobiliario' });
  };
  abrirPagina();
  // O site não é SPA: cada rota é um carregamento. Voltar por uma página guardada na memória conta como nova visita.
  addEventListener('pageshow', e => { if (e.persisted) { daVisita.length = 0; abrirPagina(); } });
  engajamento();
  aoMudar((nova, anterior) => {
    consentirGoogle(nova ?? { analytics: false, marketing: false });
    if (anterior.marketing && !nova?.marketing) revogarMeta();
    aplicar();
  });
  let telefone = false;
  addEventListener('site:medicao', ev => {         // eventos de src/site.js, que não conhece nenhuma plataforma
    const d = (ev as CustomEvent<Record<string, string>>).detail;
    if (d.evento === 'whatsapp_tentativa' && d.repeticao === 'primeira') registrarLead({ metodo: 'whatsapp', situacao: 'tentativa', posicao: d.posicao });
    if (d.evento === 'clique_telefone' && !telefone) { telefone = true; registrarLead({ metodo: 'telefone', situacao: 'tentativa', posicao: d.posicao }); }
  });
}
