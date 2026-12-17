import { NextRequest, NextResponse, connection } from 'next/server';
import {
  getPublicCourseWithSessions,
  getPublicOrganizationInfo,
} from '@/lib/attendance-repo';

export async function GET(request: NextRequest) {
  await connection();
  const slug = request.nextUrl.searchParams.get('slug') || undefined;

  try {
    const [courseData, orgInfo] = await Promise.all([
      getPublicCourseWithSessions(slug),
      getPublicOrganizationInfo(),
    ]);

    return NextResponse.json({
      ...courseData,
      organization: orgInfo,
    });
  } catch (error) {
    console.error('Failed to load public course:', error);
    return NextResponse.json(
      { error: 'Failed to load course details' },
      { status: 500 }
    );
  }
}
