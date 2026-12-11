// Sobe o produto completo (banco + app com migrações e seed) e espera ficar saudável.
import { run } from './run.mjs';

const code = run('docker', ['compose', 'up', '-d', '--build', '--wait']);
if (code !== 0) {
  console.error('\nFalha ao subir. Veja os logs com: docker compose logs app');
  process.exit(code);
}
console.log('\nCatraca no ar.');
console.log('  Produto ($WEB): http://localhost:3000');
console.log('  API de parceiros ($API): http://localhost:3000  (rotas em $API/api/partner/...)');
console.log('  Derrubar: npm run down');
