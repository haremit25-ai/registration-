import { NextRequest, NextResponse, connection } from 'next/server';
import { getPool } from '@/lib/db';

const SAFE_INLINE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
]);

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid file id' }, { status: 400 });
  }

  try {
    const pool = getPool();
    const res = await pool.query<{
      filename: string;
      mime_type: string;
      file_data: Buffer;
    }>(
      `SELECT filename, mime_type, file_data FROM public.shared_files WHERE id = $1 LIMIT 1`,
      [id]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const row = res.rows[0];
    const safeFilename = row.filename.replace(/["\r\n\\]/g, '_');
    const encodedFilename = encodeURIComponent(row.filename);
    const isSafeInline = SAFE_INLINE_MIMES.has(row.mime_type.toLowerCase());
    const contentType = isSafeInline ? row.mime_type : 'application/octet-stream';
    const disposition = isSafeInline ? 'inline' : 'attachment';

    return new NextResponse(new Uint8Array(row.file_data), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `${disposition}; filename="${safeFilename}"; filename*=UTF-8''${encodedFilename}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('Failed to serve shared file:', error);
    return NextResponse.json({ error: 'Failed to load file' }, { status: 500 });
  }
}

