import { pool } from './db/pool.js';
import { createUser, findUserByEmail, type Role } from './auth/users.js';

export const SEED_PASSWORD = 'catraca123';

export const SEED_ACCOUNTS: ReadonlyArray<{ name: string; email: string; role: Role }> = [
  { name: 'Organizador A', email: 'org.a@catraca.local', role: 'organizer' },
  { name: 'Organizador B', email: 'org.b@catraca.local', role: 'organizer' },
  { name: 'Participante Seed', email: 'participante@catraca.local', role: 'participant' },
];

/** Cria as contas da seed que ainda não existem. Pode rodar quantas vezes for preciso. */
export async function seed(): Promise<number> {
  let created = 0;
  for (const account of SEED_ACCOUNTS) {
    if (await findUserByEmail(account.email, pool)) continue;
    try {
      await createUser({ ...account, password: SEED_PASSWORD });
      created++;
    } catch (error) {
      // Outro processo criou a mesma conta entre a consulta e o insert: segue idempotente.
      if (!(await findUserByEmail(account.email, pool))) throw error;
    }
  }
  return created;
}
