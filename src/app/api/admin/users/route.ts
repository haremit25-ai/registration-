import { NextRequest, NextResponse, connection } from 'next/server';
import { getAdminSession, hashPassword } from '@/lib/auth';
import { getPool } from '@/lib/db';

export async function GET() {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const pool = getPool();
    const res = await pool.query(
      `SELECT id, username, display_name, role, is_active, created_at
       FROM public.admin_users
       ORDER BY created_at ASC`
    );
    return NextResponse.json({ users: res.rows });
  } catch (error) {
    console.error('Failed to list admin users:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      username?: string;
      displayName?: string;
      password?: string;
      role?: 'admin' | 'super_admin';
    };

    const username = (body.username || '').trim().toLowerCase().replace(/\s+/g, '');
    const displayName = (body.displayName || '').trim() || username;
    const password = body.password || '';

    if (username.length < 3 || password.length < 6) {
      return NextResponse.json(
        { error: 'Username (min 3 chars) and password (min 6 chars) are required.' },
        { status: 400 }
      );
    }

    const pool = getPool();
    const hash = hashPassword(password);
    const ins = await pool.query(
      `INSERT INTO public.admin_users (username, display_name, password_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (username) DO NOTHING
       RETURNING id, username, display_name, role, is_active, created_at`,
      [username, displayName, hash, body.role === 'super_admin' ? 'super_admin' : 'admin']
    );

    if (ins.rows.length === 0) {
      return NextResponse.json(
        { error: 'Username already exists.' },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, user: ins.rows[0] }, { status: 201 });
  } catch (error) {
    console.error('Failed to create admin user:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const id = request.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'id required' }, { status: 400 });
    }
    if (session.userId === id) {
      return NextResponse.json(
        { error: 'Cannot delete your own active account.' },
        { status: 400 }
      );
    }

    const pool = getPool();
    await pool.query(
      `DELETE FROM public.admin_users WHERE id = $1 AND role <> 'super_admin'`,
      [id]
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Failed to delete admin user:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

