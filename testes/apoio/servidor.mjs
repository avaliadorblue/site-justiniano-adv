// Serve o site com o Wrangler local. Uso: node testes/apoio/servidor.mjs <porta>
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { RAIZ } from './copia.mjs';

const [porta] = process.argv.slice(2);
const dir = process.env.RAIZ_TESTADA || RAIZ;
if (!fs.existsSync(path.join(dir, 'dist', 'index.html'))) throw new Error('dist/ não existe: rode "npm run build"');
const wrangler = path.join(RAIZ, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const filho = spawn(process.execPath, [wrangler, 'dev', '--local', '--port', porta, '--inspector-port', '0', '--show-interactive-dev-session=false'], {
  cwd: dir, stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => filho.kill(s));
filho.on('exit', c => process.exit(c ?? 0));
