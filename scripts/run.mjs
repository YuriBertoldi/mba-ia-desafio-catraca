import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Roda um comando herdando stdio, na raiz do projeto; devolve o código de saída. */
export function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) {
    console.error(`Falha ao executar ${command}: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}
