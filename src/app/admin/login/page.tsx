import { Suspense } from 'react';
import AdminLoginForm from '@/components/AdminLoginForm';

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-sm text-white">
          چاوەڕوانبە...
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}

