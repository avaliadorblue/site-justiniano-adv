// Pixel da Meta: só existe na página depois do aceite de marketing
import { injetar } from './config.ts';
import type { Parametros } from './google.ts';

interface Fbq { (...a: unknown[]): void; callMethod?: (...a: unknown[]) => void; queue: unknown[]; push: unknown; loaded: boolean; version: string }
declare global { interface Window { fbq?: Fbq; _fbq?: Fbq } }
let ligado = false;
export const metaLigada = (): boolean => ligado;

export function ligarMeta(id: string): void {
  if (ligado) return;
  ligado = true;
  const f = function (...a: unknown[]) { if (f.callMethod) f.callMethod(...a); else f.queue.push(a); } as Fbq;
  f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
  window.fbq = window._fbq = f;
  injetar('https://connect.facebook.net/pt_BR/fbevents.js');
  f('set', 'autoConfig', false, id);               // sem captura automática de cliques, textos e campos
  f('init', id);                                   // sem dados pessoais: eles só vão, em SHA-256, pelo servidor
}
export function eventoMeta(nome: string, p: Parametros, eventId: string, padrao: boolean): void {
  if (ligado) window.fbq!(padrao ? 'track' : 'trackCustom', nome, p, { eventID: eventId });
}
export const revogarMeta = (): void => { if (ligado) { window.fbq!('consent', 'revoke'); ligado = false; } };

const cookie = (n: string): string | undefined => document.cookie.split('; ').find(c => c.startsWith(n + '='))?.slice(n.length + 1);
export function idsMeta(fbclid?: string): { fbp?: string; fbc?: string } {
  return { fbp: cookie('_fbp'), fbc: cookie('_fbc') ?? (fbclid ? `fb.1.${Date.now()}.${fbclid}` : undefined) };
}
