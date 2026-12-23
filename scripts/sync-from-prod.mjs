/**
 * Safe read-only synchronization from Production (Vercel / Supabase) to Local Postgres.
 *
 * - Runs ONLY locally (never on Vercel or CI).
 * - Never writes to the production database (read-only queries / HTTP GET only).
 * - Modes:
 *   1) Full DB Mirror: if PROD_POSTGRES_URL (or PROD_POSTGRES_URL_NON_POOLING) is set,
 *      copies all 7 public tables into the local database inside a local transaction.
 *   2) Public Fallback: otherwise, if PROD_PUBLIC_URL is set (e.g. https://your-app.vercel.app),
 *      fetches /api/courses/public and syncs organization name, active courses, sessions,
 *      logos, extra info boxes, and bilingual departments without deleting local attendance logs.
 *
 * Always exits 0 when run with --quiet (e.g. on `npm run dev`) so offline dev still boots.
 */
import pg from 'pg';

const { Client } = pg;
const QUIET = process.argv.includes('--quiet');

function sanitizeConnectionString(raw) {
  return raw
    .replace(/[?&]sslmode=[^&]+/g, (m) => (m.startsWith('?') ? '?' : ''))
    .replace(/\?$/, '');
}

function parseConnIdentity(raw) {
  try {
    const u = new URL(raw);
    return `${u.hostname}:${u.port || '5432'}/${u.pathname.replace(/^\//, '')}/${u.username}`;
  } catch {
    return raw.trim();
  }
}

function logInfo(msg) {
  console.log(`[db:sync] ${msg}`);
}

function logWarn(msg) {
  console.warn(`[db:sync] ${msg}`);
}

async function getCommonColumns(srcClient, dstClient, tableName) {
  const q = `
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = $1
    ORDER BY ordinal_position ASC
  `;
  const [srcRes, dstRes] = await Promise.all([
    srcClient.query(q, [tableName]),
    dstClient.query(q, [tableName]),
  ]);
  const dstSet = new Set(dstRes.rows.map((r) => String(r.column_name)));
  return srcRes.rows
    .map((r) => String(r.column_name))
    .filter((col) => dstSet.has(col));
}

async function fullMirrorFromPostgres(srcRawUrl, dstRawUrl) {
  if (parseConnIdentity(srcRawUrl) === parseConnIdentity(dstRawUrl)) {
    if (!QUIET) {
      logInfo('Local POSTGRES_URL already points to the same database as PROD_POSTGRES_URL; nothing to copy.');
    }
    return;
  }

  const srcClient = new Client({
    connectionString: sanitizeConnectionString(srcRawUrl),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 6000,
  });

  const dstClient = new Client({
    connectionString: sanitizeConnectionString(dstRawUrl),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 6000,
  });

  await srcClient.connect();
  await dstClient.connect();

  try {
    await srcClient.query('BEGIN READ ONLY');

    const tablesInInsertOrder = [
      'admin_settings',
      'admin_users',
      'departments',
      'courses',
      'course_sessions',
      'employees',
      'attendance_records',
    ];

    const snapshot = [];
    for (const table of tablesInInsertOrder) {
      const cols = await getCommonColumns(srcClient, dstClient, table);
      if (cols.length === 0) continue;
      const quotedCols = cols.map((c) => `"${c}"`).join(', ');
      const res = await srcClient.query(`SELECT ${quotedCols} FROM public."${table}"`);
      snapshot.push({ table, cols, rows: res.rows });
    }

    await srcClient.query('COMMIT');

    await dstClient.query('BEGIN');
    await dstClient.query(
      `TRUNCATE public.attendance_records,
                public.course_sessions,
                public.courses,
                public.employees,
                public.departments,
                public.admin_users,
                public.admin_settings
       RESTART IDENTITY CASCADE`
    );

    const counts = {};
    for (const item of snapshot) {
      const { table, cols, rows } = item;
      counts[table] = rows.length;
      if (rows.length === 0) continue;

      const colList = cols.map((c) => `"${c}"`).join(', ');
      const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
      const sql = `INSERT INTO public."${table}" (${colList}) VALUES (${placeholders})`;

      for (const row of rows) {
        const values = cols.map((c) => {
          const val = row[c];
          if (
            val !== null &&
            typeof val === 'object' &&
            !(val instanceof Date) &&
            !Buffer.isBuffer(val)
          ) {
            return JSON.stringify(val);
          }
          return val;
        });
        await dstClient.query(sql, values);
      }
    }

    await dstClient.query('COMMIT');
    logInfo(
      `Full sync complete -> courses:${counts.courses ?? 0}, sessions:${counts.course_sessions ?? 0}, departments:${counts.departments ?? 0}, employees:${counts.employees ?? 0}, attendance:${counts.attendance_records ?? 0}`
    );
  } catch (err) {
    await srcClient.query('ROLLBACK').catch(() => {});
    await dstClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await srcClient.end().catch(() => {});
    await dstClient.end().catch(() => {});
  }
}

const DEFAULT_SEED_DEPARTMENTS = [
  'کارگێڕی و سەرچاوە مرۆییەکان (HR)',
  'تەکنەلۆژیای زانیاری (IT)',
  'ژمێریاری و دارایی',
  'پەیوەندییەکان و ڕاگەیاندن',
  'کاروباری یاسایی',
  'خزمەتگوزاری و لۆجستیک',
];

async function syncPublicCourseSlug(dstClient, publicBaseUrl, slugParam) {
  const endpoint = slugParam
    ? `${publicBaseUrl}/api/courses/public?slug=${encodeURIComponent(slugParam)}`
    : `${publicBaseUrl}/api/courses/public`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(endpoint, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${endpoint}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function syncPublicCatalogFromUrl(publicUrlRaw, dstRawUrl) {
  const baseUrl = publicUrlRaw.trim().replace(/\/+$/, '');
  const rootPayload = await syncPublicCourseSlug(null, baseUrl);
  const allPayloads = [rootPayload];

  const seenSlugs = new Set(
    rootPayload?.course?.slug ? [rootPayload.course.slug] : []
  );
  for (const other of rootPayload?.otherCourses || []) {
    if (!other?.slug || seenSlugs.has(other.slug)) continue;
    seenSlugs.add(other.slug);
    try {
      const p = await syncPublicCourseSlug(null, baseUrl, other.slug);
      if (p?.course) allPayloads.push(p);
    } catch {
      // skip failing secondary course fetch
    }
  }

  const dstClient = new Client({
    connectionString: sanitizeConnectionString(dstRawUrl),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 6000,
  });

  await dstClient.connect();
  try {
    await dstClient.query('BEGIN');

    if (rootPayload?.organization) {
      await dstClient.query(
        `UPDATE public.admin_settings
         SET organization_name_ku = COALESCE($1, organization_name_ku),
             organization_name_en = COALESCE($2, organization_name_en),
             updated_at = now()
         WHERE id = 1`,
        [
          rootPayload.organization.organizationNameKu || null,
          rootPayload.organization.organizationNameEn || null,
        ]
      );
    }

    const deptItems = Array.isArray(rootPayload?.departmentItems)
      ? rootPayload.departmentItems
      : (rootPayload?.departments || []).map((name) => ({ name, name_en: null }));

    const remoteDeptNames = new Set(deptItems.map((d) => d.name).filter(Boolean));
    for (const dept of deptItems) {
      if (!dept?.name) continue;
      await dstClient.query(
        `INSERT INTO public.departments (name, name_en)
         VALUES ($1, $2)
         ON CONFLICT (name) DO UPDATE SET
           name_en = COALESCE(EXCLUDED.name_en, public.departments.name_en)`,
        [dept.name, dept.name_en || null]
      );
    }

    if (remoteDeptNames.size > 0) {
      for (const seedDept of DEFAULT_SEED_DEPARTMENTS) {
        if (!remoteDeptNames.has(seedDept)) {
          await dstClient.query(
            `DELETE FROM public.departments
             WHERE name = $1
               AND NOT EXISTS (
                 SELECT 1 FROM public.attendance_records ar WHERE ar.department_snapshot = $1
               )`,
            [seedDept]
          );
        }
      }
    }

    for (const payload of allPayloads) {
      const c = payload?.course;
      if (!c?.slug) continue;

      if (c.is_default) {
        await dstClient.query(
          `UPDATE public.courses SET is_default = false WHERE slug <> $1 AND is_default = true`,
          [c.slug]
        );
      }

      const courseRes = await dstClient.query(
        `INSERT INTO public.courses (
           slug, title_ku, title_en, description_ku, description_en,
           location_ku, location_en, instructor_name, instructor_name_en,
           timezone, grace_period_minutes, early_checkin_minutes,
           enforce_time_window, require_daily_pin, hide_day_selector,
           extra_info_boxes, logos, is_active, is_default, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,now())
         ON CONFLICT (slug) DO UPDATE SET
           title_ku = EXCLUDED.title_ku,
           title_en = EXCLUDED.title_en,
           description_ku = EXCLUDED.description_ku,
           description_en = EXCLUDED.description_en,
           location_ku = EXCLUDED.location_ku,
           location_en = EXCLUDED.location_en,
           instructor_name = EXCLUDED.instructor_name,
           instructor_name_en = EXCLUDED.instructor_name_en,
           timezone = EXCLUDED.timezone,
           grace_period_minutes = EXCLUDED.grace_period_minutes,
           early_checkin_minutes = EXCLUDED.early_checkin_minutes,
           enforce_time_window = EXCLUDED.enforce_time_window,
           require_daily_pin = EXCLUDED.require_daily_pin,
           hide_day_selector = EXCLUDED.hide_day_selector,
           extra_info_boxes = EXCLUDED.extra_info_boxes,
           logos = EXCLUDED.logos,
           is_active = EXCLUDED.is_active,
           is_default = EXCLUDED.is_default,
           updated_at = now()
         RETURNING id`,
        [
          c.slug,
          c.title_ku,
          c.title_en ?? null,
          c.description_ku ?? null,
          c.description_en ?? null,
          c.location_ku ?? null,
          c.location_en ?? null,
          c.instructor_name ?? null,
          c.instructor_name_en ?? null,
          c.timezone || 'Asia/Baghdad',
          Number(c.grace_period_minutes ?? 15),
          Number(c.early_checkin_minutes ?? 60),
          Boolean(c.enforce_time_window),
          Boolean(c.require_daily_pin),
          Boolean(c.hide_day_selector),
          JSON.stringify(c.extra_info_boxes || []),
          JSON.stringify(c.logos || []),
          Boolean(c.is_active),
          Boolean(c.is_default),
        ]
      );

      const localCourseId = String(courseRes.rows[0].id);
      const sessions = Array.isArray(payload.sessions) ? payload.sessions : [];

      for (const s of sessions) {
        await dstClient.query(
          `INSERT INTO public.course_sessions (
             course_id, day_number, title_ku, title_en, session_date, start_time, end_time, is_open
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (course_id, day_number) DO UPDATE SET
             title_ku = EXCLUDED.title_ku,
             title_en = EXCLUDED.title_en,
             session_date = EXCLUDED.session_date,
             start_time = EXCLUDED.start_time,
             end_time = EXCLUDED.end_time,
             is_open = EXCLUDED.is_open`,
          [
            localCourseId,
            Number(s.day_number),
            s.title_ku,
            s.title_en ?? null,
            String(s.session_date).slice(0, 10),
            String(s.start_time),
            String(s.end_time),
            Boolean(s.is_open),
          ]
        );
      }

      if (sessions.length > 0) {
        const dayNums = sessions.map((s) => Number(s.day_number));
        await dstClient.query(
          `DELETE FROM public.course_sessions cs
           WHERE cs.course_id = $1
             AND NOT (cs.day_number = ANY($2::int[]))
             AND NOT EXISTS (
               SELECT 1 FROM public.attendance_records ar WHERE ar.session_id = cs.id
             )`,
          [localCourseId, dayNums]
        );
      }
    }

    await dstClient.query('COMMIT');
    logInfo(
      `Public sync complete from ${baseUrl} -> courses:${allPayloads.filter((p) => p?.course).length}, departments:${deptItems.length}. (Set PROD_POSTGRES_URL in .env.local to also mirror private employee/attendance records.)`
    );
  } catch (err) {
    await dstClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await dstClient.end().catch(() => {});
  }
}

async function main() {
  if (process.env.VERCEL || process.env.CI) {
    return;
  }

  const localRawUrl = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || '';
  if (!localRawUrl) {
    if (!QUIET) logWarn('Missing POSTGRES_URL in .env.local; skipping sync.');
    return;
  }

  const prodDbUrl = (
    process.env.PROD_POSTGRES_URL_NON_POOLING ||
    process.env.PROD_POSTGRES_URL ||
    ''
  ).trim();
  const prodPublicUrl = (process.env.PROD_PUBLIC_URL || '').trim();

  if (prodDbUrl) {
    await fullMirrorFromPostgres(prodDbUrl, localRawUrl);
    return;
  }

  if (prodPublicUrl) {
    await syncPublicCatalogFromUrl(prodPublicUrl, localRawUrl);
    return;
  }

  if (!QUIET) {
    logInfo('Neither PROD_POSTGRES_URL nor PROD_PUBLIC_URL is set in .env.local; skipping sync.');
  }
}

main().catch((err) => {
  logWarn(`Sync skipped (${err?.message || String(err)})`);
  process.exit(QUIET ? 0 : 1);
});

