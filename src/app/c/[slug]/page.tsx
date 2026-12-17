import { Suspense } from 'react';
import CheckInExperience from '@/components/CheckInExperience';

async function CourseCheckInContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ day?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const dayNum = sp.day ? Number(sp.day) : undefined;

  return (
    <CheckInExperience
      initialSlug={slug}
      initialDayParam={dayNum && Number.isFinite(dayNum) ? dayNum : undefined}
    />
  );
}

export default function CourseCheckInPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ day?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
          چاوەڕوانبە...
        </div>
      }
    >
      <CourseCheckInContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

