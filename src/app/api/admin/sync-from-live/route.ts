import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { ensureSchemaReady } from '@/lib/ensure-schema';
import { buildEmployeeIdentityKey } from '@/lib/kurdish-helpers';
import { sanitizeCertificateConfig, sanitizeCourseLogos, sanitizeExtraInfoBoxes } from '@/lib/attendance-repo';
import type { AttendanceLogItem, CourseRecord, CourseSessionAdmin, DepartmentItem } from '@/lib/types';

function extractCookieValue(res: Response, cookieName: string): string | null {
  const anyHeaders = res.headers as Headers & { getSetCookie?: () => string[] };
  const setCookies =
    typeof anyHeaders.getSetCookie === 'function'
      ? anyHeaders.getSetCookie()
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie')!]
        : [];

  for (const raw of setCookies) {
    const match = raw.match(new RegExp(`(?:^|,\\s*)${cookieName}=([^;]+)`));
    if (match?.[1]) return match[1];
  }
  return null;
}

export async function POST(request: NextRequest) {
  if (process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
    return NextResponse.json(
      { error: 'Live-to-local sync is disabled on Vercel deployments.' },
      { status: 403 }
    );
  }

  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      liveUrl?: string;
      username?: string;
      password?: string;
    };

    const rawUrl = (body.liveUrl || '').trim().replace(/\/+$/, '');
    const username = (body.username || '').trim();
    const password = body.password || '';

    if (!/^https?:\/\/[^/]+/i.test(rawUrl)) {
      return NextResponse.json(
        { error: 'Please enter a valid live URL starting with https://' },
        { status: 400 }
      );
    }

    const parsedLive = new URL(rawUrl);
    if (/^(localhost|127\.0\.0\.1)$/i.test(parsedLive.hostname)) {
      return NextResponse.json(
        { error: 'Please enter the remote online URL, not localhost.' },
        { status: 400 }
      );
    }

    if (!password) {
      return NextResponse.json(
        { error: 'Online admin password is required.' },
        { status: 400 }
      );
    }

    const baseUrl = `${parsedLive.protocol}//${parsedLive.host}`;

    const loginRes = await fetch(`${baseUrl}/api/admin/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'login',
        username,
        password,
      }),
      redirect: 'manual',
    });

    if (!loginRes.ok) {
      const errJson = (await loginRes.json().catch(() => ({}))) as { error?: string };
      return NextResponse.json(
        {
          error:
            errJson.error ||
            'Online admin sign-in failed. Check username & password for the live site.',
        },
        { status: loginRes.status === 401 ? 401 : 400 }
      );
    }

    const sessionToken = extractCookieValue(loginRes, 'ta_admin_session');
    if (!sessionToken) {
      return NextResponse.json(
        { error: 'Failed to receive online session cookie.' },
        { status: 502 }
      );
    }

    const authHeaders = {
      Cookie: `ta_admin_session=${sessionToken}`,
    };

    const [sessionInfoRes, coursesRes, deptsRes, publicRes] = await Promise.all([
      fetch(`${baseUrl}/api/admin/session`, { headers: authHeaders, cache: 'no-store' }),
      fetch(`${baseUrl}/api/admin/courses`, { headers: authHeaders, cache: 'no-store' }),
      fetch(`${baseUrl}/api/admin/departments`, { headers: authHeaders, cache: 'no-store' }),
      fetch(`${baseUrl}/api/courses/public`, { cache: 'no-store' }),
    ]);

    if (!coursesRes.ok) {
      return NextResponse.json(
        { error: `Failed to fetch online courses (HTTP ${coursesRes.status}).` },
        { status: 502 }
      );
    }

    const sessionInfo = sessionInfoRes.ok
      ? ((await sessionInfoRes.json()) as {
          organizationNameKu?: string;
          organizationNameEn?: string;
          siteUrl?: string;
        })
      : {};

    const coursesPayload = (await coursesRes.json()) as {
      courses: Array<{
        course: CourseRecord;
        sessions: CourseSessionAdmin[];
      }>;
    };

    let deptRows: DepartmentItem[] = [];
    if (deptsRes.ok) {
      const dJson = (await deptsRes.json()) as { departments?: DepartmentItem[] };
      deptRows = Array.isArray(dJson.departments) ? dJson.departments : [];
    } else if (publicRes.ok) {
      const pJson = (await publicRes.json()) as {
        departments?: string[];
        departmentItems?: Array<{ name: string; name_en: string | null }>;
      };
      const items = pJson.departmentItems || (pJson.departments || []).map((n) => ({ name: n, name_en: null }));
      deptRows = items.map((d, idx) => ({
        id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
        name: d.name,
        name_en: d.name_en ?? null,
      }));
    }

    const attendanceBundles = await Promise.all(
      (coursesPayload.courses || []).map(async (bundle) => {
        const res = await fetch(
          `${baseUrl}/api/admin/attendance?courseId=${encodeURIComponent(bundle.course.id)}`,
          { headers: authHeaders, cache: 'no-store' }
        );
        if (!res.ok) {
          throw new Error(`Failed to fetch attendance for ${bundle.course.title_ku}`);
        }
        return (await res.json()) as {
          course: CourseRecord;
          sessions: CourseSessionAdmin[];
          logs: AttendanceLogItem[];
        };
      })
    );

    await ensureSchemaReady();
    const pool = getPool();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      if (sessionInfo.organizationNameKu || sessionInfo.organizationNameEn) {
        await client.query(
          `UPDATE public.admin_settings
           SET organization_name_ku = COALESCE($1, organization_name_ku),
               organization_name_en = COALESCE($2, organization_name_en),
               site_url = COALESCE($3, site_url),
               updated_at = now()
           WHERE id = 1`,
          [
            sessionInfo.organizationNameKu || null,
            sessionInfo.organizationNameEn || null,
            sessionInfo.siteUrl || baseUrl,
          ]
        );
      }

      await client.query(
        `TRUNCATE public.attendance_records,
                  public.course_sessions,
                  public.courses,
                  public.employees,
                  public.departments
         RESTART IDENTITY CASCADE`
      );

      for (const d of deptRows) {
        await client.query(
          `INSERT INTO public.departments (id, name, name_en)
           VALUES ($1, $2, $3)
           ON CONFLICT (name) DO UPDATE SET name_en = EXCLUDED.name_en`,
          [d.id, d.name, d.name_en ?? null]
        );
      }

      const validCourseIds = new Set<string>();
      const validSessionIds = new Set<string>();
      let sessionCount = 0;

      for (const bundle of coursesPayload.courses || []) {
        const c = bundle.course;
        validCourseIds.add(c.id);

        await client.query(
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
            JSON.stringify(sanitizeExtraInfoBoxes(c.extra_info_boxes)),
            JSON.stringify(sanitizeCourseLogos(c.logos)),
            JSON.stringify(sanitizeCertificateConfig(c.certificate_config)),
            Boolean(c.is_active),
            Boolean(c.is_default),
            c.created_at || new Date().toISOString(),
            c.updated_at || new Date().toISOString(),
          ]
        );

        for (const s of bundle.sessions || []) {
          validSessionIds.add(s.id);
          sessionCount += 1;
          await client.query(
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

      const employeeMap = new Map<
        string,
        {
          id: string;
          identityKey: string;
          fullName: string;
          department: string;
          phone: string;
          employeeCode: string | null;
          jobTitle: string | null;
        }
      >();
      const usedIdentityKeys = new Set<string>();
      const seenAttendanceIds = new Set<string>();
      const attendanceToInsert: AttendanceLogItem[] = [];

      for (const attBundle of attendanceBundles) {
        for (const log of attBundle.logs || []) {
          if (!validCourseIds.has(log.course_id) || !validSessionIds.has(log.session_id)) {
            continue;
          }
          if (!employeeMap.has(log.employee_id)) {
            let key = buildEmployeeIdentityKey(log.phone, log.employee_code);
            if (!key || usedIdentityKeys.has(key)) {
              key = `${key || 'emp'}:${log.employee_id.slice(0, 8)}`;
            }
            usedIdentityKeys.add(key);
            employeeMap.set(log.employee_id, {
              id: log.employee_id,
              identityKey: key,
              fullName: log.full_name,
              department: log.department,
              phone: log.phone,
              employeeCode: log.employee_code ?? null,
              jobTitle: log.job_title ?? null,
            });
          }
          if (!seenAttendanceIds.has(log.id)) {
            seenAttendanceIds.add(log.id);
            attendanceToInsert.push(log);
          }
        }
      }

      for (const emp of employeeMap.values()) {
        await client.query(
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

      for (const log of attendanceToInsert) {
        await client.query(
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

      await client.query('COMMIT');

      return NextResponse.json({
        ok: true,
        counts: {
          courses: validCourseIds.size,
          sessions: sessionCount,
          departments: deptRows.length,
          employees: employeeMap.size,
          attendanceRecords: attendanceToInsert.length,
        },
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Sync from live failed:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to sync from live site.' },
      { status: 500 }
    );
  }
}

