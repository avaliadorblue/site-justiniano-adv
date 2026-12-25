// Serve o site com o Wrangler local. Uso: node testes/apoio/servidor.mjs <site|ads|gtm> <porta>
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { RAIZ } from './copia.mjs';
import { simularMidia } from './simular-midia.mjs';

const [variante, porta] = process.argv.slice(2);
let dir = process.env.RAIZ_TESTADA || RAIZ;
if (variante !== 'site') {
  const { dir: copia, verificacao } = simularMidia(variante);
  if (!verificacao.ok) throw new Error(verificacao.saida);
  dir = copia;
}
if (!fs.existsSync(path.join(dir, 'dist', 'index.html'))) throw new Error('dist/ não existe: rode "npm run build"');
const wrangler = path.join(RAIZ, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const filho = spawn(process.execPath, [wrangler, 'dev', '--local', '--port', porta, '--inspector-port', '0', '--show-interactive-dev-session=false'], {
  cwd: dir, stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => filho.kill(s));
filho.on('exit', c => process.exit(c ?? 0));
