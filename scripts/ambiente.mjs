// Lê e valida a configuração pública de rastreamento. Origem: ambiente do processo e, no computador, .dev.vars
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseEnv } from 'node:util';

export function lerAmbiente(raiz) {
  const arq = path.join(raiz, '.dev.vars');
  const env = { ...(fs.existsSync(arq) ? parseEnv(fs.readFileSync(arq, 'utf8')) : {}), ...process.env };
  const v = n => String(env[n] ?? '').trim();
  const formatos = { PUBLIC_GTM_ID: /^GTM-[A-Z0-9]{4,12}$/, PUBLIC_GA4_ID: /^G-[A-Z0-9]{6,14}$/, PUBLIC_GOOGLE_ADS_ID: /^AW-\d{8,14}$/, PUBLIC_GOOGLE_ADS_CONVERSION_LABEL: /^[\w-]{6,40}$/, PUBLIC_META_PIXEL_ID: /^\d{10,20}$/, PUBLIC_CONSENT_MODE: /^(avancado|basico)$/, PUBLIC_NEWSLETTER: /^[01]$/, PUBLIC_NEWSLETTER_MODAL: /^[01]$/ };
  for (const [n, re] of Object.entries(formatos)) if (v(n) && !re.test(v(n))) throw new Error(`${n} inválido: "${v(n)}"`);
  const [gtm, ga4, adsId, rotulo, pixel] = ['PUBLIC_GTM_ID', 'PUBLIC_GA4_ID', 'PUBLIC_GOOGLE_ADS_ID', 'PUBLIC_GOOGLE_ADS_CONVERSION_LABEL', 'PUBLIC_META_PIXEL_ID'].map(v);
  if (!adsId !== !rotulo) throw new Error('Preencha PUBLIC_GOOGLE_ADS_ID e PUBLIC_GOOGLE_ADS_CONVERSION_LABEL juntos');
  if (gtm && (ga4 || adsId)) console.warn('Aviso: PUBLIC_GTM_ID está preenchido. GA4 e Google Ads não são carregados pelo site: configure-os no Tag Manager.');
  const servicos = { ...(gtm ? { gtm } : { ...(ga4 && { ga4 }), ...(adsId && { ads: { id: adsId, rotulo } }) }), ...(pixel && { pixel }) };
  const newsletter = v('PUBLIC_NEWSLETTER') === '1', modal = newsletter && v('PUBLIC_NEWSLETTER_MODAL') === '1', midia = Object.keys(servicos).length > 0;
  if ((midia || newsletter) && !v('RASTREAMENTO_APROVACAO')) throw new Error('RASTREAMENTO_APROVACAO: registre quem aprovou e a data antes de ligar rastreamento ou newsletter');
  const modo = v('PUBLIC_CONSENT_MODE') || 'avancado';
  // Mude TEXTO_ESCOLHA ao alterar a finalidade ou o texto do banner: a pergunta volta a ser feita a todos
  const TEXTO_ESCOLHA = '2';
  const versao = createHash('sha256').update(TEXTO_ESCOLHA + modo + JSON.stringify(servicos)).digest('hex').slice(0, 8);
  const google = !!(gtm || ga4 || adsId);
  return { midia, newsletter, modal, google, avancado: google && modo === 'avancado', servicos, json: JSON.stringify({ versao, modo, ...servicos, ...(modal && { modal }) }), provedores: [google && 'o Google', pixel && 'a Meta'].filter(Boolean).join(' e ') };
}
