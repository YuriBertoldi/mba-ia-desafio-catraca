// Derruba tudo que `npm run up` iniciou. Use `npm run down -- --volumes` para apagar também os dados.
import { run } from './run.mjs';

const args = ['compose', 'down', '--remove-orphans'];
if (process.argv.includes('--volumes')) args.push('--volumes');
process.exit(run('docker', args));
