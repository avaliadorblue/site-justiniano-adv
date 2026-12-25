// Monta uma cópia com rastreamento e newsletter ligados por identificadores FICTÍCIOS e o aviso "aprovado" só na cópia
import fs from 'node:fs';
import path from 'node:path';
import { copiar, rodar, trocar } from './copia.mjs';

const COMUM = { RASTREAMENTO_APROVACAO: 'TESTE SINTÉTICO', PUBLIC_META_PIXEL_ID: '000000000000000', PUBLIC_NEWSLETTER: '1' };
const FICTICIOS = {
  ads: { ...COMUM, PUBLIC_GA4_ID: 'G-TESTE00000', PUBLIC_GOOGLE_ADS_ID: 'AW-000000000', PUBLIC_GOOGLE_ADS_CONVERSION_LABEL: 'rotuloTeste', PUBLIC_CONSENT_MODE: 'avancado', PUBLIC_NEWSLETTER_MODAL: '1' },
  gtm: { ...COMUM, PUBLIC_GTM_ID: 'GTM-TESTE00', PUBLIC_CONSENT_MODE: 'basico' },
};

export function simularMidia(variante, nome = variante, { aprovarPolitica = true, env = {} } = {}) {
  const dir = copiar(nome), ambiente = { ...FICTICIOS[variante], ...env };
  if (aprovarPolitica) {
    const politica = path.join(dir, 'src', 'paginas', 'privacidade.html');
    trocar(politica, '"situacao": "minuta"', '"situacao": "aprovada"');
    fs.writeFileSync(politica, fs.readFileSync(politica, 'utf8').replace(/<strong data-pendente[^>]*>a confirmar<\/strong>/g, 'valor sintético de teste'));
  }
  const build = rodar('build.mjs', dir, ambiente);
  if (!build.ok) return { dir, build, verificacao: build };
  return { dir, build, verificacao: rodar('verificar.mjs', dir, ambiente) };
}
