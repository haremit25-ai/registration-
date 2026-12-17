import pg, { type Pool } from 'pg';
import { attachDatabasePool } from '@vercel/functions';

// Keep PostgreSQL DATE (OID 1082) as literal "YYYY-MM-DD" strings to prevent UTC timezone day-shifts.
pg.types.setTypeParser(1082, (val: string) => val);

let pool: Pool | null = null;

function sanitizeConnectionString(raw: string): string {
  return raw
    .replace(/[?&]sslmode=[^&]+/g, (m) => (m.startsWith('?') ? '?' : ''))
    .replace(/\?$/, '');
}

/**
 * Lazily initialize a pooled Postgres client wired to Vercel Fluid Compute
 * connection lifecycle management. Never called at module evaluation time so
 * `next build` succeeds even if runtime secrets aren't injected yet.
 */
export function getPool(): Pool {
  if (pool) return pool;

  const raw = process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING;
  if (!raw) {
    throw new Error('Missing POSTGRES_URL environment variable.');
  }

  pool = new pg.Pool({
    connectionString: sanitizeConnectionString(raw),
    ssl: { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 20000,
  });

  attachDatabasePool(pool);
  return pool;
}
