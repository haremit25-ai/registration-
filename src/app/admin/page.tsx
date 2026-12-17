import { Suspense } from 'react';
import AdminDashboard from '@/components/AdminDashboard';

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
          چاوەڕوانبە...
        </div>
      }
    >
      <AdminDashboard />
    </Suspense>
  );
}
