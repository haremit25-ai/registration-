import type { Metadata } from 'next';
import '@fontsource-variable/noto-sans-arabic';
import './globals.css';

export const metadata: Metadata = {
  title: 'سیستەمی تۆمارکردنی ئامادەبووان | Training Attendance',
  description:
    'سیستەمی ئەلیکترۆنی تۆمارکردنی بەشداربووانی خول و ڕاهێنان بە QR کۆد لەگەڵ Supabase و Vercel.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ckb" dir="rtl" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
