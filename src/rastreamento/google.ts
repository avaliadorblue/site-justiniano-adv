// Google: Tag Manager OU gtag direto (GA4 e Ads). Nunca os dois, para não contar em dobro. Consent Mode v2.
import type { Config } from './config.ts';
import { injetar, pagina } from './config.ts';
import { PAGINAS_SEM_MARKETING } from '../compartilhado/regras.ts';
import type { Escolha } from './consentimento.ts';
import { enderecoLimpo } from './atribuicao.ts';

export type Parametros = Record<string, string | number | boolean | object | undefined>;
declare global { interface Window { dataLayer?: unknown[] } }

let ligado = false, cfg: Config;
// O gtag.js só reconhece o objeto "arguments", não uma lista comum
// eslint-disable-next-line prefer-rest-params
const gtag: (...a: unknown[]) => void = function (..._a: unknown[]) { window.dataLayer!.push(arguments); };
const sinal = (v: boolean): string => (v ? 'granted' : 'denied');
export const googleLigado = (): boolean => ligado;

export function consentirGoogle(e: Escolha): void {
  if (!ligado) return;
  const pessoal = sinal(e.marketing && !PAGINAS_SEM_MARKETING.includes(pagina));
  gtag('consent', 'update', {
    ad_storage: sinal(e.marketing), ad_user_data: pessoal, ad_personalization: pessoal, analytics_storage: sinal(e.analytics),
  });
  if (cfg.gtm) window.dataLayer!.push({ endereco: enderecoLimpo() });  // com o aceite, passa a incluir gclid
  else gtag('set', { page_location: enderecoLimpo() });
}
export function ligarGoogle(c: Config, e: Escolha, escolhida: boolean): void {
  const id = c.gtm ?? c.ga4 ?? c.ads?.id;
  if (ligado || !id) return;
  ligado = true; cfg = c;
  window.dataLayer = [];
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
  gtag('set', 'ads_data_redaction', true);
  if (escolhida) consentirGoogle(e);
  if (c.gtm) {
    window.dataLayer.push({ 'gtm.blocklist': ['customScripts', 'nonGooglePixels'] }); // sem HTML personalizado nem um segundo Pixel
    window.dataLayer.push({ endereco: enderecoLimpo(), 'gtm.start': Date.now(), event: 'gtm.js' });
    injetar('https://www.googletagmanager.com/gtm.js?id=' + c.gtm);
    return;
  }
  gtag('js', new Date());
  gtag('set', { page_location: enderecoLimpo() });
  if (c.ga4) gtag('config', c.ga4, { send_page_view: false });
  if (c.ads) gtag('config', c.ads.id, { send_page_view: false, allow_enhanced_conversions: true });
  injetar('https://www.googletagmanager.com/gtag/js?id=' + id);
}
/** GA4 ou GTM */
export function eventoGoogle(nome: string, p: Parametros, usuario?: Parametros): void {
  if (!ligado) return;
  if (cfg.gtm) window.dataLayer!.push({ ecommerce: null }, { event: nome, ...p, ...(usuario && { user_data: usuario }) });
  else if (cfg.ga4) gtag('event', nome, { ...p, send_to: cfg.ga4 });
}
/** Remarketing do Google Ads: visita à página, só com aceite de marketing */
export function remarketingGoogle(): void {
  if (ligado && cfg.ads && !cfg.gtm && !PAGINAS_SEM_MARKETING.includes(pagina)) gtag('event', 'page_view', { send_to: cfg.ads.id });
}
export function conversaoAds(eventId: string, usuario?: Parametros): void {
  if (!ligado || !cfg.ads || cfg.gtm) return;
  if (usuario) gtag('set', 'user_data', usuario);   // conversões otimizadas: só dados já em SHA-256
  gtag('event', 'conversion', { send_to: `${cfg.ads.id}/${cfg.ads.rotulo}`, transaction_id: eventId });
}
