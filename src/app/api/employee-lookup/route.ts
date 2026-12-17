import { NextRequest, NextResponse } from 'next/server';
import { findEmployeeProfileAndProgress } from '@/lib/attendance-repo';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      courseId?: string;
      query?: string;
    };

    const courseId = body.courseId?.trim();
    const query = body.query?.trim();

    if (!courseId || !query || query.length < 2) {
      return NextResponse.json({ employee: null, progress: [] });
    }

    const result = await findEmployeeProfileAndProgress({ courseId, query });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Employee lookup failed:', error);
    return NextResponse.json({ error: 'Lookup failed' }, { status: 500 });
  }
}

