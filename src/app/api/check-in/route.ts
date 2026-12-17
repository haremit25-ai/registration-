import { NextRequest, NextResponse } from 'next/server';
import { metric } from '@vercel/functions';
import { submitEmployeeCheckIn } from '@/lib/attendance-repo';
import { normalizePhone } from '@/lib/kurdish-helpers';

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  try {
    const body = (await request.json()) as {
      courseId?: string;
      sessionId?: string;
      fullName?: string;
      department?: string;
      phone?: string;
      employeeCode?: string;
      jobTitle?: string;
      dailyPin?: string;
    };

    const courseId = body.courseId?.trim() ?? '';
    const sessionId = body.sessionId?.trim() ?? '';
    const fullName = body.fullName?.trim() ?? '';
    const department = body.department?.trim() ?? '';
    const phone = body.phone?.trim() ?? '';
    const normPhone = normalizePhone(phone);

    if (
      !courseId ||
      !sessionId ||
      fullName.length < 2 ||
      department.length < 2 ||
      normPhone.length < 6
    ) {
      metric('checkin.submitted', 1, { outcome: 'validation_error' });
      return NextResponse.json({ ok: false, code: 'validation_error' }, { status: 400 });
    }

    const userAgent = request.headers.get('user-agent') || undefined;
    const result = await submitEmployeeCheckIn({
      courseId,
      sessionId,
      fullName,
      department,
      phone,
      employeeCode: body.employeeCode?.trim(),
      jobTitle: body.jobTitle?.trim(),
      dailyPin: body.dailyPin?.trim(),
      userAgent,
    });

    if (!result.ok) {
      metric('checkin.submitted', 1, { outcome: result.code });
      const status =
        result.code === 'not_found'
          ? 404
          : result.code === 'invalid_pin'
            ? 403
            : 400;
      return NextResponse.json(result, { status });
    }

    metric('checkin.submitted', 1, {
      outcome: result.alreadyCheckedIn ? 'duplicate' : 'created',
      status: result.record.status,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Check-in error:', error);
    metric('checkin.submitted', 1, { outcome: 'error' });
    return NextResponse.json(
      { ok: false, code: 'server_error' },
      { status: 500 }
    );
  } finally {
    metric('checkin.duration_ms', performance.now() - startedAt);
  }
}

