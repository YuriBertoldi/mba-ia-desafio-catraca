import { pool, type DbClient } from '../db/pool.js';
import { newId } from '../lib/ids.js';
import { hashPassword } from '../lib/password.js';

export type Role = 'participant' | 'organizer';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

interface UserRow extends User {
  password_hash: string;
}

export async function findUserByEmail(email: string, db: DbClient = pool): Promise<UserRow | null> {
  const { rows } = await db.query<UserRow>(
    'SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = lower($1)',
    [email],
  );
  return rows[0] ?? null;
}

export class EmailTakenError extends Error {}

export async function createUser(
  input: { name: string; email: string; password: string; role: Role },
  db: DbClient = pool,
): Promise<User> {
  const passwordHash = await hashPassword(input.password);
  try {
    const { rows } = await db.query<User>(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, email, role`,
      [newId('usr'), input.name, input.email, passwordHash, input.role],
    );
    return rows[0]!;
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new EmailTakenError('E-mail já cadastrado');
    throw error;
  }
}
