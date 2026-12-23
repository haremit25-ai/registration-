import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { cookies } from 'next/headers';
import { getPool } from './db';
import { ensureSchemaReady, isSchemaDriftError } from './ensure-schema';

export const ADMIN_COOKIE_NAME = 'ta_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface AdminSessionPayload {
  role: 'super_admin' | 'admin';
  userId?: string;
  username?: string;
  name: string;
  iat: number;
  exp: number;
}

function getFallbackDatabaseSecret(): string | null {
  const fallbackSeed =
    process.env.SUPABASE_JWT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.POSTGRES_PASSWORD;
  if (!fallbackSeed) return null;
  return createHmac('sha256', 'ta-admin-session-key-v1')
    .update(fallbackSeed)
    .digest('hex');
}

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;

  const fallback = getFallbackDatabaseSecret();
  if (fallback) return fallback;

  if (process.env.NODE_ENV !== 'production') {
    return 'dev-only-fallback-secret-change-in-prod';
  }
  throw new Error('AUTH_SECRET environment variable is required in production.');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  const expectedBuf = Buffer.from(hashHex, 'hex');
  const actualBuf = scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyPlaintextSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function signSessionToken(params: {
  name: string;
  username?: string;
  userId?: string;
  role?: 'super_admin' | 'admin';
}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminSessionPayload = {
    role: params.role || 'admin',
    userId: params.userId,
    username: params.username,
    name: params.name,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): AdminSessionPayload | null {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;

  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig) return null;

  try {
    const expectedSig = createHmac('sha256', getSigningSecret())
      .update(encoded)
      .digest('base64url');

    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as AdminSessionPayload;

    if (decoded.role !== 'admin' && decoded.role !== 'super_admin') return null;
    if (typeof decoded.exp !== 'number' || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}

async function getSharedDbCertSecret(): Promise<string | null> {
  const loadSecret = async (): Promise<string | null> => {
    const pool = getPool();
    const res = await pool.query<{ cert_signing_secret: string | null }>(
      `SELECT cert_signing_secret FROM public.admin_settings WHERE id = 1 LIMIT 1`
    );
    if (res.rows.length === 0) return null;
    const existing = res.rows[0].cert_signing_secret?.trim();
    if (existing) return existing;

    const generated = randomBytes(32).toString('hex');
    const upd = await pool.query<{ cert_signing_secret: string | null }>(
      `UPDATE public.admin_settings
       SET cert_signing_secret = $1
       WHERE id = 1 AND cert_signing_secret IS NULL
       RETURNING cert_signing_secret`,
      [generated]
    );
    if (upd.rows[0]?.cert_signing_secret) {
      return upd.rows[0].cert_signing_secret.trim();
    }

    const retry = await pool.query<{ cert_signing_secret: string | null }>(
      `SELECT cert_signing_secret FROM public.admin_settings WHERE id = 1 LIMIT 1`
    );
    return retry.rows[0]?.cert_signing_secret?.trim() || null;
  };

  try {
    return await loadSecret();
  } catch (err) {
    if (isSchemaDriftError(err)) {
      try {
        await ensureSchemaReady();
        return await loadSecret();
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function getCertificateSigningSecret(): Promise<string> {
  const shared = await getSharedDbCertSecret();
  return shared || getSigningSecret();
}

export function signCertificateToken(
  params: {
    courseId: string;
    employeeId: string;
  },
  explicitSecret?: string
): string {
  const payload = {
    v: 1,
    cid: params.courseId,
    eid: params.employeeId,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', explicitSecret || getSigningSecret())
    .update(`cert-v1:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyCertificateToken(
  token: string | undefined,
  extraSecrets?: string[]
): { courseId: string; employeeId: string } | null {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;

  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig) return null;

  try {
    const primary = getSigningSecret();
    const fallback = getFallbackDatabaseSecret();
    const rawCandidates = [
      ...(extraSecrets || []),
      primary,
      ...(fallback ? [fallback] : []),
    ];
    const candidateSecrets = Array.from(new Set(rawCandidates.filter(Boolean)));

    const sigBuf = Buffer.from(sig, 'utf8');
    const matched = candidateSecrets.some((sec) => {
      const expectedSig = createHmac('sha256', sec)
        .update(`cert-v1:${encoded}`)
        .digest('base64url');
      const expectedBuf = Buffer.from(expectedSig, 'utf8');
      return sigBuf.length === expectedBuf.length && timingSafeEqual(sigBuf, expectedBuf);
    });

    if (!matched) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as { v?: number; cid?: string; eid?: string };

    if (decoded.v !== 1 || !decoded.cid || !decoded.eid) return null;
    return {
      courseId: String(decoded.cid),
      employeeId: String(decoded.eid),
    };
  } catch {
    return null;
  }
}

export async function verifyCertificateTokenAsync(
  token: string | undefined
): Promise<{ courseId: string; employeeId: string } | null> {
  const shared = await getSharedDbCertSecret();
  return verifyCertificateToken(token, shared ? [shared] : undefined);
}
