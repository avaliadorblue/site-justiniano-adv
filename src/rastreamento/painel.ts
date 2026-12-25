// Banner de consentimento e gestão da escolha no rodapé
import { $, paginaMedida } from './config.ts';
import { aoMudar, decidir, escolha, escolhida, type Escolha } from './consentimento.ts';

let abertoPor: HTMLElement | null = null, rascunho = false;

function apagarCookies(e: Escolha): void {
  const alvo = [!e.marketing && '_gcl_|_gac_|_fbp|_fbc', !e.analytics && '_ga|_gid'].filter(Boolean).join('|');
  if (!alvo) return;
  const re = new RegExp(`^(${alvo})`), partes = location.hostname.split('.');
  for (const c of document.cookie.split(';')) {
    const nome = c.split('=')[0]!.trim();
    if (!re.test(nome)) continue;
    const fim = nome + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    document.cookie = fim;
    for (let i = 0; i < partes.length - 1; i++) document.cookie = fim + '; domain=.' + partes.slice(i).join('.');
  }
}
export function iniciarPainel(): void {
  const painel = $('midia-escolha'), gerir = $('midia-gerir'), estado = $('midia-estado');
  const analytics = $<HTMLInputElement>('midia-analytics'), marketing = $<HTMLInputElement>('midia-marketing');
  if (!painel || !gerir || !estado || !analytics || !marketing) return;
  const mostrar = (abrir: boolean) => { painel.hidden = !abrir; };
  const atualizar = () => {
    const e = escolha();
    estado.textContent = !escolhida() ? 'sem escolha, só os necessários' : e.analytics && e.marketing ? 'tudo aceito' : e.analytics ? 'necessários e analytics' : e.marketing ? 'necessários e marketing' : 'só os necessários';
    analytics.checked = e.analytics; marketing.checked = e.marketing;
  };
  const fechar = () => { mostrar(false); abertoPor?.focus({ preventScroll: true }); abertoPor = null; };
  addEventListener('site:medicao', ev => { if ((ev as CustomEvent<Record<string, string>>).detail.evento === 'formulario_inicio') rascunho = true; });
  aoMudar((nova, antes) => {
    atualizar();
    const e = nova ?? { analytics: false, marketing: false };
    apagarCookies(e);
    const retirou = (antes.analytics && !e.analytics) || (antes.marketing && !e.marketing);
    if (retirou && !rascunho) { location.reload(); return; } // descarrega de vez o código das plataformas
    $('midia-perguntas')!.hidden = retirou; $('midia-recarregar-bloco')!.hidden = !retirou;
    if (retirou) { mostrar(true); $('midia-recarregar')!.focus(); } // há rascunho: a pessoa decide quando recarregar
    else if (nova) fechar();
    else mostrar(paginaMedida);
  });
  $('midia-recusar')!.addEventListener('click', () => decidir({ analytics: false, marketing: false }));
  $('midia-aceitar')!.addEventListener('click', () => decidir({ analytics: true, marketing: true }));
  $('midia-salvar')!.addEventListener('click', () => decidir({ analytics: analytics.checked, marketing: marketing.checked }));
  $('midia-recarregar')!.addEventListener('click', () => location.reload());
  gerir.addEventListener('click', () => { abertoPor = gerir; mostrar(true); $('midia-titulo')!.focus(); });
  painel.addEventListener('keydown', e => { if (e.key === 'Escape' && escolhida()) fechar(); }); // fechar não vale como escolha
  atualizar();
  $('midia-gestao')!.hidden = false;
  if (!escolhida() && paginaMedida) mostrar(true);
}
