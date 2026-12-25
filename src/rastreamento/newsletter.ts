// Cadastro para receber conteúdo informativo. O lead só é registrado depois da confirmação do provedor de e-mail.
import { EMAIL, PAGINAS_SEM_MARKETING, normalizarEmail, sha256 } from '../compartilhado/regras.ts';
import { $, pagina, type Config } from './config.ts';
import { escolha } from './consentimento.ts';
import { atribuicao, preencherOcultos } from './atribuicao.ts';
import { idsMeta, metaLigada } from './meta.ts';
import { novoId, registrarLead } from './tracking.ts';

const VISTO = 'justiniano:newsletter', DIAS = 30;

function prepararForm(form: HTMLFormElement, aoConcluir: () => void): void {
  const inicio = Date.now(), aviso = form.querySelector<HTMLElement>('[data-aviso]')!, botao = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const campo = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
  form.noValidate = true;
  preencherOcultos(form);
  form.addEventListener('submit', e => { e.preventDefault(); void enviar(); });
  async function enviar(): Promise<void> {
    if (botao.disabled) return;
    const email = normalizarEmail(campo('email').value);
    const falha = !EMAIL.test(email) ? ['email', 'Confira o e-mail, por exemplo nome@exemplo.com.'] : !campo('aceite').checked ? ['aceite', 'Marque a autorização para receber os conteúdos.'] : null;
    for (const n of ['email', 'aceite']) campo(n).removeAttribute('aria-invalid');
    if (falha) { aviso.textContent = falha[1]!; campo(falha[0]!).setAttribute('aria-invalid', 'true'); campo(falha[0]!).focus(); return; }
    preencherOcultos(form);
    botao.disabled = true; aviso.textContent = 'Enviando…';
    const id = novoId(), marketing = escolha().marketing && metaLigada();
    try {
      const r = await fetch('/api/newsletter/subscribe', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email, nome: campo('nome').value.trim(), tema: campo('tema').value, aceite: true, site_url: campo('site_url').value, ms: Date.now() - inicio, pagina,
          event_id: id, atribuicao: atribuicao(), consentimento_marketing: marketing, ...(marketing && idsMeta(atribuicao().ultima.fbclid)),
        }),
      });
      if (r.status === 429) throw new Error('Muitas tentativas. Aguarde um minuto e tente de novo.');
      if (!r.ok) throw new Error('Não foi possível cadastrar agora. Tente mais tarde.');
      form.reset(); aviso.textContent = 'Cadastro recebido. Se chegar um e-mail de confirmação, abra-o para concluir.';
      const usuario = escolha().marketing && !PAGINAS_SEM_MARKETING.includes(pagina) ? { sha256_email_address: await sha256(emailGoogle(email)) } : undefined;
      registrarLead({ metodo: 'newsletter', situacao: 'cadastro_confirmado' }, id, usuario);
      aoConcluir();
    } catch (erro) {
      aviso.textContent = erro instanceof Error && !(erro instanceof TypeError) ? erro.message : 'Sem conexão. Tente de novo.';
    } finally { botao.disabled = false; }
  }
}
/** O Google ignora pontos antes de @gmail.com */
const emailGoogle = (e: string): string => e.replace(/^(.*)@(gmail|googlemail)\.com$/, (_, u: string, d: string) => `${u.replaceAll('.', '')}@${d}.com`);
const lembrar = (): void => { try { localStorage.setItem(VISTO, String(Date.now())); } catch { /* segue */ } };

export function iniciarNewsletter(cfg: Config): void {
  document.querySelectorAll<HTMLFormElement>('form[data-newsletter]').forEach(f => prepararForm(f, cfg.modal ? lembrar : () => {}));
  const secao = $('newsletter');
  if (secao) secao.hidden = false;
  const modal = $<HTMLDialogElement>('newsletter-modal');
  if (!cfg.modal || !modal || !matchMedia('(hover: hover) and (min-width: 48em)').matches) return;
  // Uma vez a cada 30 dias, depois de 30 segundos, e nunca durante um rascunho, o consentimento ou o aviso do WhatsApp
  let ocupado = false;
  addEventListener('site:medicao', () => { ocupado = true; });
  const inicio = Date.now();
  const sair = (e: MouseEvent) => {
    if (e.relatedTarget || e.clientY > 0 || ocupado || $<HTMLTextAreaElement>('rascunho')?.value.trim() || Date.now() - inicio < 30_000 || $('midia-escolha')?.hidden === false) return;
    try { if (Date.now() - Number(localStorage.getItem(VISTO) ?? 0) < DIAS * 864e5) return; } catch { return; }
    document.removeEventListener('mouseout', sair);
    lembrar(); modal.showModal();
  };
  document.addEventListener('mouseout', sair);
  modal.querySelector('[data-fechar]')!.addEventListener('click', () => modal.close());
}
