import { NextRequest, NextResponse, connection } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  getAdminSession,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifyPlaintextSecret,
} from '@/lib/auth';
import { getPool } from '@/lib/db';
import { ensureSchemaReady, isUndefinedTableError } from '@/lib/ensure-schema';

function attachAdminCookie(response: NextResponse, token: string) {
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '');
}

function normalizeBaseUrl(raw?: string | null): string {
  const trimmed = raw?.trim() || '';
  if (!trimmed) return '';
  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return `${parsed.protocol}//${parsed.host}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function resolveVercelBaseUrl(request: NextRequest, storedSiteUrl?: string | null): string {
  const saved = normalizeBaseUrl(storedSiteUrl);
  if (saved) return saved;

  const envExplicit = normalizeBaseUrl(
    process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.SITE_URL
  );
  if (envExplicit) return envExplicit;

  const prodVercel = normalizeBaseUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  if (prodVercel) return prodVercel;

  const host =
    request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
  if (host && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
    const proto = request.headers.get('x-forwarded-proto') || 'https';
    const headerUrl = normalizeBaseUrl(`${proto}://${host}`);
    if (headerUrl) return headerUrl;
  }

  const branchVercel = normalizeBaseUrl(process.env.VERCEL_URL);
  if (branchVercel) return branchVercel;

  return '';
}

async function readSessionState(request: NextRequest) {
  const pool = getPool();
  const [session, dbRes, usersRes] = await Promise.all([
    getAdminSession(),
    pool.query(
      `SELECT admin_name, organization_name_ku, organization_name_en, site_url FROM public.admin_settings WHERE id = 1`
    ),
    pool.query(`SELECT count(*)::int AS cnt FROM public.admin_users WHERE is_active = true`),
  ]);

  const row = dbRes.rows[0];
  const userCount = Number(usersRes.rows[0]?.cnt ?? 0);
  const envPasswordManaged = Boolean(process.env.ADMIN_PASSWORD);
  const setupRequired = !row && userCount === 0 && !envPasswordManaged;
  const savedSiteUrl = row?.site_url ? String(row.site_url) : '';
  const vercelUrl = resolveVercelBaseUrl(request, savedSiteUrl);

  return {
    authenticated: Boolean(session),
    setupRequired,
    envPasswordManaged,
    adminName: session?.name || (row ? String(row.admin_name) : 'Admin'),
    username: session?.username || '',
    role: session?.role || 'admin',
    organizationNameKu: row
      ? String(row.organization_name_ku)
      : 'سیستەمی تۆمارکردنی ئامادەبووانی خول',
    organizationNameEn: row
      ? String(row.organization_name_en)
      : 'Training Attendance System',
    siteUrl: savedSiteUrl,
    vercelUrl,
    isLocalEnvironment: !process.env.VERCEL && !process.env.VERCEL_ENV,
    defaultLiveSyncUrl:
      !process.env.VERCEL && !process.env.VERCEL_ENV
        ? process.env.PROD_PUBLIC_URL || 'https://registration-gray-ten.vercel.app'
        : '',
  };
}

export async function GET(request: NextRequest) {
  await connection();
  try {
    return NextResponse.json(await readSessionState(request), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (isUndefinedTableError(error)) {
      try {
        await ensureSchemaReady();
        return NextResponse.json(await readSessionState(request), {
          headers: { 'Cache-Control': 'no-store' },
        });
      } catch (retryError) {
        console.error('Admin session GET auto-init failed:', retryError);
      }
    } else {
      console.error('Admin session GET failed:', error);
    }
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action?: 'setup' | 'login' | 'logout' | 'update_security' | 'update_site_url';
      username?: string;
      password?: string;
      currentPassword?: string;
      newPassword?: string;
      adminName?: string;
      organizationNameKu?: string;
      organizationNameEn?: string;
      siteUrl?: string;
    };

    const pool = getPool();

    if (body.action === 'logout') {
      const res = NextResponse.json({ ok: true });
      res.cookies.delete(ADMIN_COOKIE_NAME);
      return res;
    }

    if (body.action === 'setup') {
      if (process.env.ADMIN_PASSWORD) {
        return NextResponse.json(
          { error: 'Admin password is managed by environment configuration.' },
          { status: 400 }
        );
      }

      const password = body.password ?? '';
      const adminName = body.adminName?.trim() || 'Admin';
      const username = normalizeUsername(body.username || adminName) || 'admin';
      const orgKu =
        body.organizationNameKu?.trim() || 'سیستەمی تۆمارکردنی ئامادەبووانی خول';
      const orgEn =
        body.organizationNameEn?.trim() || 'Training Attendance System';

      if (password.length < 6) {
        return NextResponse.json(
          { error: 'Password must be at least 6 characters.' },
          { status: 400 }
        );
      }

      const hash = hashPassword(password);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const insertRes = await client.query(
          `INSERT INTO public.admin_settings (
             id, admin_name, password_hash, organization_name_ku, organization_name_en
           ) VALUES (1, $1, $2, $3, $4)
           ON CONFLICT (id) DO NOTHING
           RETURNING id`,
          [adminName, hash, orgKu, orgEn]
        );

        if (insertRes.rows.length === 0) {
          await client.query('ROLLBACK');
          return NextResponse.json(
            { error: 'Admin account is already configured.' },
            { status: 409 }
          );
        }

        const userRes = await client.query(
          `INSERT INTO public.admin_users (username, display_name, password_hash, role)
           VALUES ($1, $2, $3, 'super_admin')
           RETURNING id`,
          [username, adminName, hash]
        );
        await client.query('COMMIT');

        const token = signSessionToken({
          name: adminName,
          username,
          userId: String(userRes.rows[0].id),
          role: 'super_admin',
        });
        const res = NextResponse.json({ ok: true, authenticated: true });
        attachAdminCookie(res, token);
        return res;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    }

    if (body.action === 'login') {
      const password = body.password ?? '';
      const rawUsername = normalizeUsername(body.username || '');

      if (!password) {
        return NextResponse.json({ error: 'Password required.' }, { status: 400 });
      }

      const envPass = process.env.ADMIN_PASSWORD;
      if (envPass && verifyPlaintextSecret(password, envPass)) {
        const token = signSessionToken({
          name: rawUsername || 'Admin',
          username: rawUsername || 'admin',
          userId: 'env',
          role: 'super_admin',
        });
        const res = NextResponse.json({ ok: true, authenticated: true });
        attachAdminCookie(res, token);
        return res;
      }

      // Check admin_users first
      let matchedUser:
        | {
            id: string;
            username: string;
            display_name: string;
            password_hash: string;
            role: 'super_admin' | 'admin';
          }
        | undefined;

      if (rawUsername) {
        const userRes = await pool.query(
          `SELECT id, username, display_name, password_hash, role
           FROM public.admin_users
           WHERE is_active = true
             AND (lower(username) = $1 OR lower(regexp_replace(display_name, '\\s+', '', 'g')) = $1)
           LIMIT 1`,
          [rawUsername]
        );
        matchedUser = userRes.rows[0];
      } else {
        // Only if single user exists and username omitted
        const userRes = await pool.query(
          `SELECT id, username, display_name, password_hash, role
           FROM public.admin_users
           WHERE is_active = true
           ORDER BY created_at ASC`
        );
        if (userRes.rows.length === 1) {
          matchedUser = userRes.rows[0];
        }
      }

      if (matchedUser) {
        const valid = verifyPassword(password, String(matchedUser.password_hash));
        if (!valid) {
          return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
        }
        const token = signSessionToken({
          name: String(matchedUser.display_name),
          username: String(matchedUser.username),
          userId: String(matchedUser.id),
          role: matchedUser.role,
        });
        const res = NextResponse.json({ ok: true, authenticated: true });
        attachAdminCookie(res, token);
        return res;
      }

      // Fallback check against legacy admin_settings if admin_users not populated
      const dbRes = await pool.query(
        `SELECT admin_name, password_hash FROM public.admin_settings WHERE id = 1`
      );
      const legacy = dbRes.rows[0];
      if (!legacy?.password_hash) {
        return NextResponse.json(
          { error: 'Admin account not configured yet.' },
          { status: 400 }
        );
      }

      const expectedLegacyUser = normalizeUsername(String(legacy.admin_name));
      if (rawUsername && rawUsername !== expectedLegacyUser && rawUsername !== 'admin') {
        return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
      }

      if (!verifyPassword(password, String(legacy.password_hash))) {
        return NextResponse.json({ error: 'Invalid credentials.' }, { status: 401 });
      }

      const token = signSessionToken({
        name: String(legacy.admin_name),
        username: expectedLegacyUser || 'admin',
        role: 'super_admin',
      });
      const res = NextResponse.json({ ok: true, authenticated: true });
      attachAdminCookie(res, token);
      return res;
    }

    if (body.action === 'update_site_url') {
      const session = await getAdminSession();
      if (!session) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const rawSite = body.siteUrl?.trim() || '';
      const cleaned = rawSite ? normalizeBaseUrl(rawSite) : '';
      if (rawSite && !cleaned) {
        return NextResponse.json(
          { error: 'Please enter a valid URL starting with https://' },
          { status: 400 }
        );
      }
      const saveSiteUrl = async () => {
        await pool.query(
          `INSERT INTO public.admin_settings (id, admin_name, password_hash, site_url, updated_at)
           VALUES (1, 'Admin', $1, $2, now())
           ON CONFLICT (id) DO UPDATE SET
             site_url = EXCLUDED.site_url,
             updated_at = now()`,
          [hashPassword('changeme123'), cleaned || null]
        );
      };
      try {
        await saveSiteUrl();
      } catch (err) {
        if (isUndefinedTableError(err)) {
          await ensureSchemaReady();
          await saveSiteUrl();
        } else {
          throw err;
        }
      }
      const vercelUrl = resolveVercelBaseUrl(request, cleaned || null);
      return NextResponse.json({ ok: true, siteUrl: cleaned, vercelUrl });
    }

    if (body.action === 'update_security') {
      const session = await getAdminSession();
      if (!session) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }

      const dbRes = await pool.query(
        `SELECT admin_name, password_hash, organization_name_ku, organization_name_en
         FROM public.admin_settings WHERE id = 1`
      );
      const row = dbRes.rows[0];

      const adminName =
        body.adminName?.trim() || session.name || (row ? String(row.admin_name) : 'Admin');
      const orgKu =
        body.organizationNameKu?.trim() ||
        (row ? String(row.organization_name_ku) : 'سیستەمی تۆمارکردنی ئامادەبووانی خول');
      const orgEn =
        body.organizationNameEn?.trim() ||
        (row ? String(row.organization_name_en) : 'Training Attendance System');

      let updatedHash: string | null = null;
      if (body.newPassword) {
        if (body.newPassword.length < 6) {
          return NextResponse.json(
            { error: 'New password must be at least 6 characters.' },
            { status: 400 }
          );
        }

        if (session.userId && session.userId !== 'env') {
          const userRes = await pool.query(
            `SELECT password_hash FROM public.admin_users WHERE id = $1`,
            [session.userId]
          );
          const currentHash = userRes.rows[0]?.password_hash;
          if (currentHash && (!body.currentPassword || !verifyPassword(body.currentPassword, String(currentHash)))) {
            return NextResponse.json(
              { error: 'Current password is incorrect.' },
              { status: 403 }
            );
          }
        } else if (row?.password_hash && !process.env.ADMIN_PASSWORD) {
          if (!body.currentPassword || !verifyPassword(body.currentPassword, String(row.password_hash))) {
            return NextResponse.json(
              { error: 'Current password is incorrect.' },
              { status: 403 }
            );
          }
        }

        updatedHash = hashPassword(body.newPassword);
      }

      if (session.userId && session.userId !== 'env') {
        await pool.query(
          `UPDATE public.admin_users
           SET display_name = $2,
               password_hash = COALESCE($3, password_hash),
               updated_at = now()
           WHERE id = $1`,
          [session.userId, adminName, updatedHash]
        );
      }

      await pool.query(
        `INSERT INTO public.admin_settings (
           id, admin_name, password_hash, organization_name_ku, organization_name_en, updated_at
         ) VALUES (1, $1, $2, $3, $4, now())
         ON CONFLICT (id) DO UPDATE SET
           admin_name = CASE WHEN $5 THEN EXCLUDED.admin_name ELSE public.admin_settings.admin_name END,
           password_hash = CASE WHEN $6 THEN EXCLUDED.password_hash ELSE public.admin_settings.password_hash END,
           organization_name_ku = EXCLUDED.organization_name_ku,
           organization_name_en = EXCLUDED.organization_name_en,
           updated_at = now()`,
        [
          adminName,
          updatedHash || (row ? String(row.password_hash) : hashPassword('changeme123')),
          orgKu,
          orgEn,
          session.role === 'super_admin',
          Boolean(updatedHash && session.role === 'super_admin'),
        ]
      );

      const token = signSessionToken({
        name: adminName,
        username: session.username,
        userId: session.userId,
        role: session.role,
      });
      const res = NextResponse.json({ ok: true });
      attachAdminCookie(res, token);
      return res;
    }

    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    console.error('Admin session POST failed:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
