// Gates do projeto: typecheck, lint e testes automatizados contra PostgreSQL real, em containers.
// Sempre derruba o ambiente dos gates no fim e sai com o código do container `gates`.
import { basename } from 'node:path';
import { root, run } from './run.mjs';

// Projeto compose próprio (pasta + "-gates"): não colide com o ambiente de `npm run up`
// nem com os gates de outra worktree.
const project = `${basename(root)}-gates`.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
const file = ['compose', '-p', project, '-f', 'compose.gates.yaml'];
const code = run('docker', [
  ...file,
  'up',
  '--build',
  '--attach',
  'gates',
  '--abort-on-container-exit',
  '--exit-code-from',
  'gates',
]);
run('docker', [...file, 'down', '--volumes', '--remove-orphans']);
console.log(code === 0 ? '\nGates: OK' : `\nGates: FALHOU (código ${code})`);
process.exit(code);
