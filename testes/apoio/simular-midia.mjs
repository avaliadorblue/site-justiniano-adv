// Monta uma cópia com a mídia ligada por identificadores FICTÍCIOS e o aviso de privacidade "aprovado" só na cópia
import fs from 'node:fs';
import path from 'node:path';
import { copiar, rodar, trocar } from './copia.mjs';

const FICTICIOS = {
  ads: { googleAds: { id: 'AW-000000000', rotulo: 'rotuloTeste' }, metaPixel: '000000000000000' },
  gtm: { gtm: 'GTM-TESTE00', metaPixel: '000000000000000' },
};

export function simularMidia(variante, nome = variante, { aprovarPolitica = true } = {}) {
  const dir = copiar(nome), arq = path.join(dir, 'site.config.json');
  const cfg = JSON.parse(fs.readFileSync(arq, 'utf8'));
  cfg.midia = { ativa: true, aprovacao: 'TESTE SINTÉTICO', ...FICTICIOS[variante] };
  fs.writeFileSync(arq, JSON.stringify(cfg, null, 2));
  if (aprovarPolitica) {
    const politica = path.join(dir, 'src', 'paginas', 'privacidade.html');
    trocar(politica, '"situacao": "minuta"', '"situacao": "aprovada"');
    fs.writeFileSync(politica, fs.readFileSync(politica, 'utf8').replaceAll(' data-pendente', ''));
  }
  const build = rodar('build.mjs', dir);
  if (!build.ok) throw new Error(build.saida);
  return { dir, verificacao: rodar('verificar.mjs', dir) };
}
