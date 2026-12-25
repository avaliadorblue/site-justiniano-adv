// Entrada. Independe de src/site.js: se este arquivo falhar, os contatos e o rascunho continuam iguais.
import { lerConfig } from './config.ts';
import { iniciarConsentimento } from './consentimento.ts';
import { iniciarAtribuicao } from './atribuicao.ts';
import { iniciarTracking } from './tracking.ts';
import { iniciarPainel } from './painel.ts';
import { iniciarNewsletter } from './newsletter.ts';

const cfg = lerConfig();
if (cfg) {
  iniciarConsentimento(cfg.versao);
  iniciarAtribuicao();
  iniciarTracking(cfg);
  iniciarPainel();
  iniciarNewsletter(cfg);
}
