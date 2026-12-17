import { NextRequest, NextResponse, connection } from 'next/server';
import {
  getPublicCourseWithSessions,
  getPublicOrganizationInfo,
  listPublicDepartments,
} from '@/lib/attendance-repo';
import { ensureSchemaReady, isSchemaDriftError } from '@/lib/ensure-schema';

async function loadPublicPayload(slug?: string) {
  const [courseData, orgInfo, departments] = await Promise.all([
    getPublicCourseWithSessions(slug),
    getPublicOrganizationInfo(),
    listPublicDepartments(),
  ]);
  return {
    ...courseData,
    organization: orgInfo,
    departments,
  };
}

export async function GET(request: NextRequest) {
  await connection();
  const slug = request.nextUrl.searchParams.get('slug') || undefined;

  try {
    const payload = await loadPublicPayload(slug);
    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (isSchemaDriftError(error)) {
      try {
        await ensureSchemaReady();
        const payload = await loadPublicPayload(slug);
        return NextResponse.json(payload, {
          headers: { 'Cache-Control': 'no-store' },
        });
      } catch (retryError) {
        console.error('Failed to auto-initialize schema and load course:', retryError);
      }
    } else {
      console.error('Failed to load public course:', error);
    }

    return NextResponse.json(
      { error: 'Failed to load course details' },
      { status: 500 }
    );
  }
}
