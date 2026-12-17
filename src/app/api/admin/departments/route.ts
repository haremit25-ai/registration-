import { NextRequest, NextResponse, connection } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { listAdminDepartments } from '@/lib/attendance-repo';
import { ensureSchemaReady, isSchemaDriftError } from '@/lib/ensure-schema';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const departments = await listAdminDepartments();
    return NextResponse.json({ departments }, { headers: NO_STORE });
  } catch (err) {
    if (isSchemaDriftError(err)) {
      try {
        await ensureSchemaReady();
        const departments = await listAdminDepartments();
        return NextResponse.json({ departments }, { headers: NO_STORE });
      } catch (retryErr) {
        console.error('Departments GET retry failed:', retryErr);
      }
    } else {
      console.error('Departments GET failed:', err);
    }
    return NextResponse.json(
      { error: 'Failed to load departments' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { name?: string; nameEn?: string };
    const name = body.name?.trim() || '';
    const nameEn = body.nameEn?.trim() || null;

    if (name.length < 2 || name.length > 120) {
      return NextResponse.json(
        { error: 'Department name must be between 2 and 120 characters' },
        { status: 400 }
      );
    }

    const insertOrSelect = async () => {
      const pool = getPool();
      const inserted = await pool.query<{ id: string; name: string; name_en: string | null }>(
        `INSERT INTO public.departments (name, name_en)
         VALUES ($1, $2)
         ON CONFLICT (name) DO NOTHING
         RETURNING id, name, name_en`,
        [name, nameEn]
      );
      if (inserted.rows[0]) {
        return { department: inserted.rows[0], created: true };
      }
      const existing = await pool.query<{ id: string; name: string; name_en: string | null }>(
        `SELECT id, name, name_en FROM public.departments WHERE name = $1 LIMIT 1`,
        [name]
      );
      return { department: existing.rows[0], created: false };
    };

    let result;
    try {
      result = await insertOrSelect();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        result = await insertOrSelect();
      } else {
        throw err;
      }
    }

    return NextResponse.json(
      { department: result.department, created: result.created },
      { status: result.created ? 201 : 200, headers: NO_STORE }
    );
  } catch (err) {
    console.error('Departments POST failed:', err);
    return NextResponse.json(
      { error: 'Failed to create department' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      id?: string;
      name?: string;
      nameEn?: string | null;
    };
    const id = body.id?.trim();
    const name = body.name?.trim();
    const nameEn = body.nameEn !== undefined ? body.nameEn?.trim() || null : undefined;

    if (!id) {
      return NextResponse.json({ error: 'Department id is required' }, { status: 400 });
    }
    if (name !== undefined && (name.length < 2 || name.length > 120)) {
      return NextResponse.json(
        { error: 'Department name must be between 2 and 120 characters' },
        { status: 400 }
      );
    }

    const runUpdate = async () => {
      const pool = getPool();
      const res = await pool.query<{ id: string; name: string; name_en: string | null }>(
        `UPDATE public.departments
         SET name = COALESCE($2, name),
             name_en = CASE WHEN $3 THEN $4 ELSE name_en END
         WHERE id = $1
         RETURNING id, name, name_en`,
        [id, name ?? null, nameEn !== undefined, nameEn ?? null]
      );
      return res.rows[0];
    };

    let dept;
    try {
      dept = await runUpdate();
    } catch (err) {
      if (isSchemaDriftError(err)) {
        await ensureSchemaReady();
        dept = await runUpdate();
      } else {
        throw err;
      }
    }

    if (!dept) {
      return NextResponse.json({ error: 'Department not found' }, { status: 404 });
    }
    return NextResponse.json({ department: dept }, { headers: NO_STORE });
  } catch (err) {
    console.error('Departments PATCH failed:', err);
    return NextResponse.json(
      { error: 'Failed to update department' },
      { status: 500 }
    );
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
      return NextResponse.json(
        { error: 'Department id is required' },
        { status: 400 }
      );
    }

    const pool = getPool();
    await pool.query(`DELETE FROM public.departments WHERE id = $1`, [id]);

    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    console.error('Departments DELETE failed:', err);
    return NextResponse.json(
      { error: 'Failed to delete department' },
      { status: 500 }
    );
  }
}

