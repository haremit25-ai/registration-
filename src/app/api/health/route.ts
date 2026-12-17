import { NextResponse, connection } from 'next/server';
import { getPool } from '@/lib/db';

export async function GET() {
  await connection();
  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    return NextResponse.json({ ok: true, database: 'connected' });
  } catch (error) {
    console.error('Health check failed:', error);
    return NextResponse.json({ ok: false, database: 'error' }, { status: 500 });
  }
}
