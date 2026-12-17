import { NextRequest, NextResponse } from 'next/server';
import type {
  CertificateConfig,
  CourseExtraInfoBox,
  CourseLogoItem,
} from '@/lib/types';
import {
  updateCourseAndSessions,
  updateCourseBranding,
  updateCourseCertificateConfig,
} from '@/lib/attendance-repo';
import { getAdminSession } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { ensureSchemaReady, isSchemaDriftError } from '@/lib/ensure-schema';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      brandingOnly?: boolean;
      certificateOnly?: boolean;
      certificateConfig?: CertificateConfig;
      titleKu?: string;
      titleEn?: string;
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
      extraInfoBoxes?: CourseExtraInfoBox[];
      logos?: CourseLogoItem[];
      isActive?: boolean;
      isDefault?: boolean;
      sessions?: Array<{
        id?: string;
        dayNumber: number;
        titleKu: string;
        titleEn?: string;
        sessionDate: string;
        startTime: string;
        endTime: string;
        dailyPin?: string;
        isOpen: boolean;
      }>;
    };

    if (body.brandingOnly) {
      const runBrandingPatch = () =>
        updateCourseBranding(id, {
          extraInfoBoxes: Array.isArray(body.extraInfoBoxes)
            ? body.extraInfoBoxes
            : undefined,
          logos: Array.isArray(body.logos) ? body.logos : undefined,
        });

      let course;
      try {
        course = await runBrandingPatch();
      } catch (err) {
        if (isSchemaDriftError(err)) {
          await ensureSchemaReady();
          course = await runBrandingPatch();
        } else {
          throw err;
        }
      }
      if (!course) {
        return NextResponse.json({ error: 'Course not found' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, course });
    }

    if (body.certificateOnly) {
      const runCertPatch = () =>
        updateCourseCertificateConfig(id, body.certificateConfig || {});

      let course;
      try {
        course = await runCertPatch();
      } catch (err) {
        if (isSchemaDriftError(err)) {
          await ensureSchemaReady();
          course = await runCertPatch();
        } else {
          throw err;
        }
      }
      if (!course) {
        return NextResponse.json({ error: 'Course not found' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, course });
    }

    if (!body.titleKu?.trim() || !Array.isArray(body.sessions) || body.sessions.length === 0) {
      return NextResponse.json(
        { error: 'Title and sessions are required.' },
        { status: 400 }
      );
    }

    const runPatch = () =>
      updateCourseAndSessions(id, {
        titleKu: body.titleKu!,
        titleEn: body.titleEn,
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
        extraInfoBoxes: Array.isArray(body.extraInfoBoxes) ? body.extraInfoBoxes : [],
        logos: Array.isArray(body.logos) ? body.logos : [],
        isActive: body.isActive ?? true,
        isDefault: Boolean(body.isDefault),
        sessions: body.sessions!.map((s, idx) => ({
          id: s.id,
          dayNumber: Number(s.dayNumber || idx + 1),
          titleKu: s.titleKu,
          titleEn: s.titleEn,
          sessionDate: s.sessionDate,
          startTime: s.startTime.length === 5 ? `${s.startTime}:00` : s.startTime,
          endTime: s.endTime.length === 5 ? `${s.endTime}:00` : s.endTime,
          dailyPin: s.dailyPin,
          isOpen: Boolean(s.isOpen),
        })),
      });

    let updated;
    try {
      updated = await runPatch();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        updated = await runPatch();
      } else {
        throw err;
      }
    }

    if (!updated) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      course: updated.course,
      sessions: updated.sessions,
    });
  } catch (error) {
    console.error('Failed to update course:', error);
    return NextResponse.json({ error: 'Failed to update course' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const pool = getPool();

    const countRes = await pool.query(`SELECT count(*)::int AS cnt FROM public.courses`);
    if (countRes.rows[0].cnt <= 1) {
      return NextResponse.json(
        { error: 'Cannot delete the only remaining course.' },
        { status: 400 }
      );
    }

    const delRes = await pool.query(
      `DELETE FROM public.courses WHERE id = $1 RETURNING is_default`,
      [id]
    );
    if (delRes.rows.length === 0) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }

    if (delRes.rows[0].is_default) {
      await pool.query(
        `UPDATE public.courses
         SET is_default = true
         WHERE id = (SELECT id FROM public.courses ORDER BY created_at DESC LIMIT 1)`
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete course:', error);
    return NextResponse.json({ error: 'Failed to delete course' }, { status: 500 });
  }
}

