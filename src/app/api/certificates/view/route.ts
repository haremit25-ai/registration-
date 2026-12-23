import { NextRequest, NextResponse, connection } from 'next/server';
import { verifyCertificateTokenAsync } from '@/lib/auth';
import {
  getPublicOrganizationInfo,
  listPublicDepartmentItems,
  sanitizeCertificateConfig,
  sanitizeCourseLogos,
  sanitizeExtraInfoBoxes,
} from '@/lib/attendance-repo';
import { getPool } from '@/lib/db';
import { ensureSchemaReady, isSchemaDriftError } from '@/lib/ensure-schema';
import type { CourseRecord, CourseSessionAdmin } from '@/lib/types';

function formatDate(val: unknown): string {
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

async function fetchCertificatePayload(courseId: string, employeeId: string) {
  const pool = getPool();
  const [courseRes, sessionsRes, attRes, org, departmentItems] = await Promise.all([
    pool.query(`SELECT * FROM public.courses WHERE id = $1 LIMIT 1`, [courseId]),
    pool.query(
      `SELECT id, course_id, day_number, title_ku, title_en, session_date, start_time, end_time, is_open
       FROM public.course_sessions
       WHERE course_id = $1
       ORDER BY day_number ASC`,
      [courseId]
    ),
    pool.query(
      `SELECT
         ar.full_name_snapshot AS full_name,
         ar.department_snapshot AS department,
         ar.phone_snapshot AS phone,
         ar.employee_code_snapshot AS employee_code,
         e.job_title
       FROM public.attendance_records ar
       JOIN public.employees e ON e.id = ar.employee_id
       WHERE ar.course_id = $1 AND ar.employee_id = $2
       ORDER BY ar.checked_in_at DESC
       LIMIT 1`,
      [courseId, employeeId]
    ),
    getPublicOrganizationInfo(),
    listPublicDepartmentItems(),
  ]);

  if (courseRes.rows.length === 0 || attRes.rows.length === 0) {
    return null;
  }

  const c = courseRes.rows[0];
  const course: CourseRecord = {
    id: String(c.id),
    slug: String(c.slug),
    title_ku: String(c.title_ku),
    title_en: c.title_en ? String(c.title_en) : null,
    description_ku: c.description_ku ? String(c.description_ku) : null,
    description_en: c.description_en ? String(c.description_en) : null,
    location_ku: c.location_ku ? String(c.location_ku) : null,
    location_en: c.location_en ? String(c.location_en) : null,
    instructor_name: c.instructor_name ? String(c.instructor_name) : null,
    instructor_name_en: c.instructor_name_en ? String(c.instructor_name_en) : null,
    timezone: String(c.timezone || 'Asia/Baghdad'),
    grace_period_minutes: Number(c.grace_period_minutes ?? 15),
    early_checkin_minutes: Number(c.early_checkin_minutes ?? 60),
    enforce_time_window: Boolean(c.enforce_time_window),
    require_daily_pin: Boolean(c.require_daily_pin),
    hide_day_selector: Boolean(c.hide_day_selector),
    extra_info_boxes: sanitizeExtraInfoBoxes(c.extra_info_boxes),
    logos: sanitizeCourseLogos(c.logos),
    certificate_config: sanitizeCertificateConfig(c.certificate_config),
    is_active: Boolean(c.is_active),
    is_default: Boolean(c.is_default),
    created_at: new Date(String(c.created_at)).toISOString(),
    updated_at: new Date(String(c.updated_at)).toISOString(),
  };

  const sessions: CourseSessionAdmin[] = sessionsRes.rows.map((r) => ({
    id: String(r.id),
    course_id: String(r.course_id),
    day_number: Number(r.day_number),
    title_ku: String(r.title_ku),
    title_en: r.title_en ? String(r.title_en) : null,
    session_date: formatDate(r.session_date),
    start_time: String(r.start_time).slice(0, 8),
    end_time: String(r.end_time).slice(0, 8),
    daily_pin: null,
    is_open: Boolean(r.is_open),
  }));

  const emp = attRes.rows[0];
  return {
    course,
    sessions,
    organization: org,
    departmentItems,
    employee: {
      employeeId,
      fullName: String(emp.full_name),
      department: String(emp.department),
      phoneLast4: String(emp.phone || '').slice(-4),
      employeeCode: emp.employee_code ? String(emp.employee_code) : null,
      jobTitle: emp.job_title ? String(emp.job_title) : null,
    },
  };
}

export async function GET(request: NextRequest) {
  await connection();
  const token = request.nextUrl.searchParams.get('token')?.trim();
  const verified = await verifyCertificateTokenAsync(token);
  if (!verified) {
    return NextResponse.json(
      { error: 'Invalid or expired certificate link.' },
      { status: 400 }
    );
  }

  try {
    let payload;
    try {
      payload = await fetchCertificatePayload(verified.courseId, verified.employeeId);
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        payload = await fetchCertificatePayload(verified.courseId, verified.employeeId);
      } else {
        throw err;
      }
    }

    if (!payload) {
      return NextResponse.json(
        { error: 'Certificate record not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Failed to load certificate view:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

