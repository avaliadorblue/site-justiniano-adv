// Cópias descartáveis do projeto em .testes/, para simular configurações e erros sem tocar no site
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const RAIZ = path.resolve(import.meta.dirname, '..', '..');

export function copiar(nome) {
  const destino = path.join(RAIZ, '.testes', nome);
  fs.rmSync(destino, { recursive: true, force: true });
  fs.mkdirSync(destino, { recursive: true });
  for (const item of ['src', 'servidor', 'scripts', 'package.json', 'site.config.json', 'tailwind.config.cjs', 'wrangler.jsonc']) fs.cpSync(path.join(RAIZ, item), path.join(destino, item), { recursive: true });
  return destino; // as dependências vêm de node_modules da raiz, que o Node encontra subindo as pastas
}

/** Troca um trecho que precisa existir uma única vez: se o código mudar, a simulação falha em vez de virar um teste vazio. */
export function trocar(arquivo, antes, depois) {
  const texto = fs.readFileSync(arquivo, 'utf8'), partes = texto.split(antes);
  if (partes.length !== 2) throw new Error(`${path.relative(RAIZ, arquivo)}: esperava 1 ocorrência de "${antes.slice(0, 70)}", encontrei ${partes.length - 1}`);
  fs.writeFileSync(arquivo, partes.join(depois));
}

/** Ambiente sem nenhuma configuração de rastreamento herdada do computador */
export const LIMPO = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(PUBLIC_|META_|EMAIL_MARKETING_|RASTREAMENTO_)/.test(k)));
export function rodar(script, cwd, env = {}) {
  const r = spawnSync(process.execPath, [path.join('scripts', script)], { cwd, encoding: 'utf8', env: { ...LIMPO, ...env } });
  return { ok: r.status === 0, saida: r.stdout + r.stderr };
}
