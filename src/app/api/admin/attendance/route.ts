import { NextRequest, NextResponse, connection } from 'next/server';
import { metric } from '@vercel/functions';
import {
  adminManualCheckIn,
  deleteCourseParticipant,
  getAdminCourseAttendance,
} from '@/lib/attendance-repo';
import { ensureSchemaReady, isSchemaDriftError } from '@/lib/ensure-schema';
import { getAdminSession } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { normalizePhone } from '@/lib/kurdish-helpers';
import type { AttendanceStatus } from '@/lib/types';

export async function GET(request: NextRequest) {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const courseId = request.nextUrl.searchParams.get('courseId');
    if (!courseId) {
      return NextResponse.json({ error: 'courseId is required' }, { status: 400 });
    }

    try {
      const data = await getAdminCourseAttendance(courseId);
      if (!data.course) {
        return NextResponse.json({ error: 'Course not found' }, { status: 404 });
      }
      return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        const data = await getAdminCourseAttendance(courseId);
        if (!data.course) {
          return NextResponse.json({ error: 'Course not found' }, { status: 404 });
        }
        return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
      }
      throw err;
    }
  } catch (error) {
    console.error('Failed to get attendance:', error);
    return NextResponse.json({ error: 'Failed to load attendance' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      courseId?: string;
      sessionId?: string;
      fullName?: string;
      department?: string;
      phone?: string;
      employeeCode?: string;
      jobTitle?: string;
      status?: AttendanceStatus;
      minutesLate?: number;
      notes?: string;
    };

    const normPhone = normalizePhone(body.phone ?? '');
    if (
      !body.courseId ||
      !body.sessionId ||
      !body.fullName?.trim() ||
      !body.department?.trim() ||
      normPhone.length < 6
    ) {
      return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 });
    }

    const result = await adminManualCheckIn({
      courseId: body.courseId,
      sessionId: body.sessionId,
      fullName: body.fullName,
      department: body.department,
      phone: body.phone ?? normPhone,
      employeeCode: body.employeeCode,
      jobTitle: body.jobTitle,
      status: body.status ?? 'on_time',
      minutesLate: Number(body.minutesLate ?? 0),
      notes: body.notes,
    });

    metric('checkin.submitted', 1, {
      outcome: 'manual_admin',
      status: body.status ?? 'on_time',
    });

    return NextResponse.json({ ok: true, id: result.id }, { status: 201 });
  } catch (error) {
    console.error('Manual check-in failed:', error);
    return NextResponse.json({ error: 'Manual check-in failed' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      id?: string;
      status?: AttendanceStatus;
      minutesLate?: number;
      notes?: string;
    };

    if (!body.id || !body.status) {
      return NextResponse.json({ error: 'id and status are required' }, { status: 400 });
    }

    const pool = getPool();
    await pool.query(
      `UPDATE public.attendance_records
       SET status = $2,
           minutes_late = $3,
           notes = $4
       WHERE id = $1`,
      [body.id, body.status, Math.max(0, Number(body.minutesLate ?? 0)), body.notes?.trim() || null]
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Failed to update attendance record:', error);
    return NextResponse.json({ error: 'Failed to update record' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const id = request.nextUrl.searchParams.get('id');
    const employeeId = request.nextUrl.searchParams.get('employeeId');
    const courseId = request.nextUrl.searchParams.get('courseId');

    if (employeeId && courseId) {
      await deleteCourseParticipant(courseId, employeeId);
      return NextResponse.json({ ok: true });
    }

    if (!id) {
      return NextResponse.json(
        { error: 'id or (employeeId and courseId) is required' },
        { status: 400 }
      );
    }

    const pool = getPool();
    await pool.query(`DELETE FROM public.attendance_records WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete attendance record:', error);
    return NextResponse.json({ error: 'Failed to delete record' }, { status: 500 });
  }
}

