import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getPool } from '@/lib/db';

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      courseId?: string;
      sessionId?: string;
      mode?: 'exclusive' | 'toggle';
      isOpen?: boolean;
    };

    const courseId = body.courseId?.trim();
    const sessionId = body.sessionId?.trim();
    if (!courseId || !sessionId) {
      return NextResponse.json(
        { error: 'courseId and sessionId are required.' },
        { status: 400 }
      );
    }

    const mode = body.mode || 'exclusive';
    const pool = getPool();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      if (mode === 'exclusive') {
        await client.query(
          `UPDATE public.course_sessions
           SET is_open = (id = $2)
           WHERE course_id = $1`,
          [courseId, sessionId]
        );
      } else {
        await client.query(
          `UPDATE public.course_sessions
           SET is_open = $3
           WHERE id = $2 AND course_id = $1`,
          [courseId, sessionId, Boolean(body.isOpen)]
        );
      }

      const sessionsRes = await client.query(
        `SELECT * FROM public.course_sessions WHERE course_id = $1 ORDER BY day_number ASC`,
        [courseId]
      );
      await client.query('COMMIT');

      return NextResponse.json({ ok: true, sessions: sessionsRes.rows });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Failed to activate session day:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

