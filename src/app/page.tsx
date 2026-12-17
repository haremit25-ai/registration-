import { Suspense } from 'react';
import CheckInExperience from '@/components/CheckInExperience';

async function HomeCheckInContent({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; course?: string }>;
}) {
  const sp = await searchParams;
  const dayNum = sp.day ? Number(sp.day) : undefined;
  return (
    <CheckInExperience
      initialSlug={sp.course || undefined}
      initialDayParam={dayNum && Number.isFinite(dayNum) ? dayNum : undefined}
    />
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; course?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
          چاوەڕوانبە...
        </div>
      }
    >
      <HomeCheckInContent searchParams={searchParams} />
    </Suspense>
  );
}
