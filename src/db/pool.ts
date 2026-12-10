import pg from 'pg';
import { config } from '../config.js';

// COUNT(*) e SUM em PostgreSQL voltam como bigint (int8); os volumes do MVP cabem em number.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number.parseInt(value, 10));

export type DbClient = pg.PoolClient | pg.Pool;

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 20 });

export async function closePool(): Promise<void> {
  await pool.end();
}
