export interface Config {
  versao: string;
  modo: 'avancado' | 'basico';
  gtm?: string;
  ga4?: string;
  ads?: { id: string; rotulo: string };
  pixel?: string;
  modal?: boolean;
}
export const $ = <T extends HTMLElement = HTMLElement>(id: string): T | null => document.getElementById(id) as T | null;
export function lerConfig(): Config | null {
  try { return JSON.parse($('rastreamento-config')?.textContent ?? '') as Config; } catch { return null; }
}
export const pagina = document.body.dataset.pagina ?? '';
/** 404 e aviso de privacidade só oferecem a gestão da escolha */
export const paginaMedida = /^(inicial|tema)$/.test(document.body.dataset.tipo ?? '');
export function injetar(url: string): void {
  const s = document.createElement('script');
  s.async = true; s.src = url;
  document.head.appendChild(s);
}
