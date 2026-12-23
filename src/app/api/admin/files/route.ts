import { NextRequest, NextResponse, connection } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { ensureSchemaReady, isSchemaDriftError } from '@/lib/ensure-schema';
import type { SharedFileItem } from '@/lib/types';

const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB safe for Vercel Serverless payload limit
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const queryFiles = async () => {
    const pool = getPool();
    const res = await pool.query<SharedFileItem>(
      `SELECT id, filename, mime_type, size_bytes, created_at
       FROM public.shared_files
       ORDER BY created_at DESC
       LIMIT 30`
    );
    return res.rows;
  };

  try {
    let files;
    try {
      files = await queryFiles();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        files = await queryFiles();
      } else {
        throw err;
      }
    }
    return NextResponse.json({ files }, { headers: NO_STORE });
  } catch (error) {
    console.error('Failed to list shared files:', error);
    return NextResponse.json({ error: 'Failed to list files' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const uploaded = formData.get('file');
    if (!(uploaded instanceof File)) {
      return NextResponse.json({ error: 'File field is required' }, { status: 400 });
    }

    if (uploaded.size === 0 || uploaded.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: 'File must be between 1 byte and 3 MB.' },
        { status: 400 }
      );
    }

    const filename = (uploaded.name || 'document.pdf').trim().slice(0, 180);
    const mimeType = (uploaded.type || 'application/octet-stream').trim().slice(0, 120);
    const buf = Buffer.from(await uploaded.arrayBuffer());

    const insertFile = async () => {
      const pool = getPool();
      const res = await pool.query<SharedFileItem>(
        `INSERT INTO public.shared_files (filename, mime_type, size_bytes, file_data)
         VALUES ($1, $2, $3, $4)
         RETURNING id, filename, mime_type, size_bytes, created_at`,
        [filename, mimeType, buf.length, buf]
      );
      return res.rows[0];
    };

    let fileRecord;
    try {
      fileRecord = await insertFile();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        fileRecord = await insertFile();
      } else {
        throw err;
      }
    }

    return NextResponse.json({ ok: true, file: fileRecord }, { status: 201, headers: NO_STORE });
  } catch (error) {
    console.error('Failed to upload shared file:', error);
    return NextResponse.json({ error: 'File upload failed' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const id = request.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'File id is required' }, { status: 400 });
    }

    const pool = getPool();
    await pool.query(`DELETE FROM public.shared_files WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    console.error('Failed to delete shared file:', error);
    return NextResponse.json({ error: 'Delete failed' }, { status: 500 });
  }
}

