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

function normalizePhoneSimple(rawPhone) {
  const digits = String(rawPhone || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim()
    .replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00964')) {
    const local = digits.slice(5).replace(/^0+/, '');
    return local ? `0${local}` : digits;
  }
  if (digits.startsWith('964') && digits.length >= 12) {
    const local = digits.slice(3).replace(/^0+/, '');
    return local ? `0${local}` : digits;
  }
  return digits;
}

function buildIdentityKeySimple(phone, code) {
  const p = normalizePhoneSimple(phone);
  if (p.length >= 6) return `phone:${p}`;
  const c = String(code || '').trim().toLowerCase().replace(/\s+/g, '');
  if (c) return `code:${c}`;
  return `phone:${p}`;
}

function extractCookieToken(res, name) {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')]
        : [];
  for (const raw of setCookies) {
    const m = raw.match(new RegExp(`(?:^|,\\s*)${name}=([^;]+)`));
    if (m?.[1]) return m[1];
  }
  return null;
}

async function fullMirrorViaAdminApi(publicUrlRaw, username, password, dstRawUrl) {
  const baseUrl = publicUrlRaw.trim().replace(/\/+$/, '');
  const loginRes = await fetch(`${baseUrl}/api/admin/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'login', username, password }),
    redirect: 'manual',
  });
  if (!loginRes.ok) {
    throw new Error(`Admin login to ${baseUrl} failed (HTTP ${loginRes.status})`);
  }
  const token = extractCookieToken(loginRes, 'ta_admin_session');
  if (!token) {
    throw new Error('Missing ta_admin_session cookie from live login.');
  }

  const headers = { Cookie: `ta_admin_session=${token}` };
  const [sessInfoRes, coursesRes, deptsRes] = await Promise.all([
    fetch(`${baseUrl}/api/admin/session`, { headers, cache: 'no-store' }),
    fetch(`${baseUrl}/api/admin/courses`, { headers, cache: 'no-store' }),
    fetch(`${baseUrl}/api/admin/departments`, { headers, cache: 'no-store' }),
  ]);
  if (!coursesRes.ok) {
    throw new Error(`Failed to fetch courses (HTTP ${coursesRes.status})`);
  }

  const sessInfo = sessInfoRes.ok ? await sessInfoRes.json() : {};
  const coursesJson = await coursesRes.json();
  const deptsJson = deptsRes.ok ? await deptsRes.json() : { departments: [] };

  const attendanceBundles = await Promise.all(
    (coursesJson.courses || []).map(async (b) => {
      const r = await fetch(
        `${baseUrl}/api/admin/attendance?courseId=${encodeURIComponent(b.course.id)}`,
        { headers, cache: 'no-store' }
      );
      if (!r.ok) throw new Error(`Failed attendance fetch for ${b.course.id}`);
      return await r.json();
    })
  );

  const dstClient = new Client({
    connectionString: sanitizeConnectionString(dstRawUrl),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 6000,
  });
  await dstClient.connect();

  try {
    await dstClient.query('BEGIN');

    if (sessInfo.organizationNameKu || sessInfo.organizationNameEn) {
      await dstClient.query(
        `UPDATE public.admin_settings
         SET organization_name_ku = COALESCE($1, organization_name_ku),
             organization_name_en = COALESCE($2, organization_name_en),
             site_url = COALESCE($3, site_url),
             updated_at = now()
         WHERE id = 1`,
        [
          sessInfo.organizationNameKu || null,
          sessInfo.organizationNameEn || null,
          sessInfo.siteUrl || baseUrl,
        ]
      );
    }

    await dstClient.query(
      `TRUNCATE public.attendance_records,
                public.course_sessions,
                public.courses,
                public.employees,
                public.departments
       RESTART IDENTITY CASCADE`
    );

    const deptList = Array.isArray(deptsJson.departments) ? deptsJson.departments : [];
    for (const d of deptList) {
      await dstClient.query(
        `INSERT INTO public.departments (id, name, name_en)
         VALUES ($1, $2, $3)
         ON CONFLICT (name) DO UPDATE SET name_en = EXCLUDED.name_en`,
        [d.id, d.name, d.name_en ?? null]
      );
    }

    const validCourseIds = new Set();
    const validSessionIds = new Set();
    let sessionCount = 0;

    for (const bundle of coursesJson.courses || []) {
      const c = bundle.course;
      validCourseIds.add(c.id);
      await dstClient.query(
        `INSERT INTO public.courses (
           id, slug, title_ku, title_en, description_ku, description_en,
           location_ku, location_en, instructor_name, instructor_name_en,
           timezone, grace_period_minutes, early_checkin_minutes,
           enforce_time_window, require_daily_pin, hide_day_selector,
           extra_info_boxes, logos, certificate_config,
           is_active, is_default, created_at, updated_at
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
           $11,$12,$13,$14,$15,$16,$17::jsonb,$18::jsonb,$19::jsonb,
           $20,$21,$22,$23
         )`,
        [
          c.id,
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
          JSON.stringify(c.certificate_config || {}),
          Boolean(c.is_active),
          Boolean(c.is_default),
          c.created_at || new Date().toISOString(),
          c.updated_at || new Date().toISOString(),
        ]
      );

      for (const s of bundle.sessions || []) {
        validSessionIds.add(s.id);
        sessionCount += 1;
        await dstClient.query(
          `INSERT INTO public.course_sessions (
             id, course_id, day_number, title_ku, title_en,
             session_date, start_time, end_time, daily_pin, is_open
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            s.id,
            c.id,
            Number(s.day_number),
            s.title_ku,
            s.title_en ?? null,
            String(s.session_date).slice(0, 10),
            String(s.start_time),
            String(s.end_time),
            s.daily_pin ?? null,
            Boolean(s.is_open),
          ]
        );
      }
    }

    const empMap = new Map();
    const usedKeys = new Set();
    const seenRecIds = new Set();
    const recs = [];

    for (const ab of attendanceBundles) {
      for (const log of ab.logs || []) {
        if (!validCourseIds.has(log.course_id) || !validSessionIds.has(log.session_id)) {
          continue;
        }
        if (!empMap.has(log.employee_id)) {
          let key = buildIdentityKeySimple(log.phone, log.employee_code);
          if (!key || usedKeys.has(key)) {
            key = `${key || 'emp'}:${String(log.employee_id).slice(0, 8)}`;
          }
          usedKeys.add(key);
          empMap.set(log.employee_id, {
            id: log.employee_id,
            identityKey: key,
            fullName: log.full_name,
            department: log.department,
            phone: log.phone,
            employeeCode: log.employee_code ?? null,
            jobTitle: log.job_title ?? null,
          });
        }
        if (!seenRecIds.has(log.id)) {
          seenRecIds.add(log.id);
          recs.push(log);
        }
      }
    }

    for (const emp of empMap.values()) {
      await dstClient.query(
        `INSERT INTO public.employees (
           id, identity_key, full_name, department, phone, employee_code, job_title
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          emp.id,
          emp.identityKey,
          emp.fullName,
          emp.department,
          emp.phone,
          emp.employeeCode,
          emp.jobTitle,
        ]
      );
    }

    for (const log of recs) {
      await dstClient.query(
        `INSERT INTO public.attendance_records (
           id, course_id, session_id, employee_id,
           full_name_snapshot, department_snapshot, phone_snapshot, employee_code_snapshot,
           checked_in_at, status, minutes_late, check_in_method, notes
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (session_id, employee_id) DO NOTHING`,
        [
          log.id,
          log.course_id,
          log.session_id,
          log.employee_id,
          log.full_name,
          log.department,
          log.phone,
          log.employee_code ?? null,
          log.checked_in_at,
          log.status,
          Math.max(0, Number(log.minutes_late ?? 0)),
          log.check_in_method || 'qr',
          log.notes ?? null,
        ]
      );
    }

    await dstClient.query('COMMIT');
    logInfo(
      `Admin API sync complete from ${baseUrl} -> courses:${validCourseIds.size}, sessions:${sessionCount}, departments:${deptList.length}, employees:${empMap.size}, attendance:${recs.length}`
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
  const prodAdminUser = (process.env.PROD_ADMIN_USERNAME || '').trim();
  const prodAdminPass = (process.env.PROD_ADMIN_PASSWORD || '').trim();

  if (prodDbUrl) {
    await fullMirrorFromPostgres(prodDbUrl, localRawUrl);
    return;
  }

  if (prodPublicUrl && prodAdminPass) {
    await fullMirrorViaAdminApi(prodPublicUrl, prodAdminUser, prodAdminPass, localRawUrl);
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

