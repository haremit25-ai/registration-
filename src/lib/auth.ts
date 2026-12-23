import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { cookies } from 'next/headers';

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

export function signCertificateToken(params: {
  courseId: string;
  employeeId: string;
}): string {
  const payload = {
    v: 1,
    cid: params.courseId,
    eid: params.employeeId,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', getSigningSecret())
    .update(`cert-v1:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyCertificateToken(
  token: string | undefined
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
    const candidateSecrets =
      fallback && fallback !== primary ? [primary, fallback] : [primary];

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
