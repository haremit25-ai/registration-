import { NextRequest, NextResponse, connection } from 'next/server';
import {
  getAdminSession,
  getCertificateSigningSecret,
  signCertificateToken,
} from '@/lib/auth';
import { getPool } from '@/lib/db';

export async function GET(request: NextRequest) {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const courseId = request.nextUrl.searchParams.get('courseId')?.trim();
  if (!courseId) {
    return NextResponse.json({ error: 'courseId is required' }, { status: 400 });
  }

  try {
    const pool = getPool();
    const [empRes, certSecret] = await Promise.all([
      pool.query<{ employee_id: string }>(
        `SELECT DISTINCT employee_id
         FROM public.attendance_records
         WHERE course_id = $1`,
        [courseId]
      ),
      getCertificateSigningSecret(),
    ]);

    const tokens: Record<string, string> = {};
    for (const row of empRes.rows) {
      const empId = String(row.employee_id);
      tokens[empId] = signCertificateToken(
        { courseId, employeeId: empId },
        certSecret
      );
    }

    return NextResponse.json(
      { tokens },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Failed to generate certificate tokens:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

