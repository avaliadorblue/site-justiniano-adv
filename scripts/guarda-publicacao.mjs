// Roda antes de "npm run deploy". Recusa publicar em produção enquanto o aviso de privacidade for minuta. A prévia (npm run preview) continua livre.
// Só protege esse comando: não vale para "wrangler deploy" direto, para o push no main nem para envio manual (LEIA-ME.md, "Publicar").
import path from 'node:path';
import { politicaDoSite } from './politica.mjs';

try {
  const { aprovada, versao } = politicaDoSite(path.resolve(import.meta.dirname, '..'));
  if (!aprovada) throw new Error(`o aviso de privacidade ainda não foi aprovado ("${versao}"). Veja CHECKLIST-PRIVACIDADE.md. Para revisar, use "npm run preview"`);
  console.log('Guarda de publicação: ' + versao);
} catch (e) { console.error('Publicação bloqueada: ' + e.message); process.exit(1); }
