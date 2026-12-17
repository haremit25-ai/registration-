import { randomBytes, scryptSync } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

async function main() {
  const [usernameArg, passwordArg, displayNameArg] = process.argv.slice(2);
  if (!usernameArg || !passwordArg || passwordArg.length < 6) {
    console.error('Usage: npm run admin:reset -- <username> <newPassword(min 6 chars)> [displayName]');
    process.exit(1);
  }

  const username = usernameArg.trim().toLowerCase().replace(/\s+/g, '');
  const displayName = displayNameArg?.trim() || usernameArg.trim();
  const connectionString =
    process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;

  if (!connectionString) {
    throw new Error('Missing POSTGRES_URL_NON_POOLING or POSTGRES_URL');
  }

  const cleanUrl = connectionString
    .replace(/[?&]sslmode=[^&]+/, (m) => (m.startsWith('?') ? '?' : ''))
    .replace(/\?$/, '');

  const client = new Client({
    connectionString: cleanUrl,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  try {
    const hash = hashPassword(passwordArg);
    await client.query(
      `INSERT INTO public.admin_users (username, display_name, password_hash, role, is_active)
       VALUES ($1, $2, $3, 'super_admin', true)
       ON CONFLICT (username) DO UPDATE SET
         password_hash = EXCLUDED.password_hash,
         display_name = COALESCE(NULLIF($2, ''), public.admin_users.display_name),
         is_active = true,
         updated_at = now()`,
      [username, displayName, hash]
    );
    await client.query(
      `UPDATE public.admin_settings SET password_hash = $1, updated_at = now() WHERE id = 1`,
      [hash]
    );
    console.log(`Admin credentials updated for username: ${username}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

