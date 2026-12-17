import { NextRequest, NextResponse, connection } from 'next/server';
import { metric } from '@vercel/functions';
import {
  createCourseWithSessions,
  listAdminCoursesWithSessions,
} from '@/lib/attendance-repo';
import { getAdminSession } from '@/lib/auth';
import { ensureSchemaReady, isSchemaDriftError } from '@/lib/ensure-schema';

export async function GET() {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let items;
    try {
      items = await listAdminCoursesWithSessions();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        items = await listAdminCoursesWithSessions();
      } else {
        throw err;
      }
    }
    return NextResponse.json(
      { courses: items },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Failed to list admin courses:', error);
    return NextResponse.json({ error: 'Failed to load courses' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const startedAt = performance.now();
  try {
    const body = (await request.json()) as {
      titleKu?: string;
      titleEn?: string;
      slug?: string;
      descriptionKu?: string;
      descriptionEn?: string;
      locationKu?: string;
      locationEn?: string;
      instructorName?: string;
      instructorNameEn?: string;
      gracePeriodMinutes?: number;
      earlyCheckinMinutes?: number;
      enforceTimeWindow?: boolean;
      requireDailyPin?: boolean;
      hideDaySelector?: boolean;
      isDefault?: boolean;
      sessions?: Array<{
        dayNumber: number;
        titleKu: string;
        titleEn?: string;
        sessionDate: string;
        startTime: string;
        endTime: string;
        dailyPin?: string;
        isOpen?: boolean;
      }>;
    };

    if (!body.titleKu?.trim() || !Array.isArray(body.sessions) || body.sessions.length === 0) {
      return NextResponse.json(
        { error: 'Course title and at least one session day are required.' },
        { status: 400 }
      );
    }

    const course = await createCourseWithSessions({
      titleKu: body.titleKu,
      titleEn: body.titleEn,
      slug: body.slug,
      descriptionKu: body.descriptionKu,
      descriptionEn: body.descriptionEn,
      locationKu: body.locationKu,
      locationEn: body.locationEn,
      instructorName: body.instructorName,
      instructorNameEn: body.instructorNameEn,
      gracePeriodMinutes: Number(body.gracePeriodMinutes ?? 15),
      earlyCheckinMinutes: Number(body.earlyCheckinMinutes ?? 60),
      enforceTimeWindow: Boolean(body.enforceTimeWindow),
      requireDailyPin: Boolean(body.requireDailyPin),
      hideDaySelector: Boolean(body.hideDaySelector),
      isDefault: Boolean(body.isDefault),
      sessions: body.sessions.map((s, idx) => ({
        dayNumber: Number(s.dayNumber || idx + 1),
        titleKu: s.titleKu || `ڕۆژی ${idx + 1}`,
        titleEn: s.titleEn || `Day ${idx + 1}`,
        sessionDate: s.sessionDate,
        startTime: s.startTime.length === 5 ? `${s.startTime}:00` : s.startTime,
        endTime: s.endTime.length === 5 ? `${s.endTime}:00` : s.endTime,
        dailyPin: s.dailyPin,
        isOpen: s.isOpen ?? true,
      })),
    });

    metric('courses.created', 1, { outcome: 'success' });
    return NextResponse.json({ ok: true, course }, { status: 201 });
  } catch (error) {
    console.error('Failed to create course:', error);
    metric('courses.created', 1, { outcome: 'error' });
    return NextResponse.json({ error: 'Failed to create course' }, { status: 500 });
  } finally {
    metric('courses.duration_ms', performance.now() - startedAt);
  }
}

