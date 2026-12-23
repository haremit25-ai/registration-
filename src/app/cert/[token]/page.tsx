import { Suspense } from 'react';
import CertificatePublicViewer from '@/components/CertificatePublicViewer';

async function CertificateTokenContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <CertificatePublicViewer token={decodeURIComponent(token)} />;
}

export default function PublicCertificatePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 text-sm text-slate-600">
          Loading...
        </div>
      }
    >
      <CertificateTokenContent params={params} />
    </Suspense>
  );
}

