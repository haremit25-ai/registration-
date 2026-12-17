import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const { Client } = pg;

function getBaghdadDateOffset(offsetDays) {
  const now = new Date();
  const baghdadNow = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  baghdadNow.setUTCDate(baghdadNow.getUTCDate() + offsetDays);
  return baghdadNow.toISOString().slice(0, 10);
}

async function main() {
  const connectionString =
    process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;

  if (!connectionString) {
    throw new Error('Missing POSTGRES_URL_NON_POOLING or POSTGRES_URL in environment.');
  }

  const cleanUrl = connectionString
    .replace(/[?&]sslmode=[^&]+/, (m) => (m.startsWith('?') ? '?' : ''))
    .replace(/\?$/, '');

  const client = new Client({
    connectionString: cleanUrl,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();

  try {
    const migrationsDir = join(process.cwd(), 'supabase', 'migrations');
    const files = readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const schemaSql = readFileSync(join(migrationsDir, file), 'utf8');
      await client.query(schemaSql);
      console.log(`Applied ${file}`);
    }

    const existing = await client.query('SELECT count(*)::int AS cnt FROM public.courses');
    if (existing.rows[0].cnt === 0) {
      const courseRes = await client.query(
        `INSERT INTO public.courses (
          slug,
          title_ku,
          title_en,
          description_ku,
          description_en,
          location_ku,
          location_en,
          instructor_name,
          timezone,
          grace_period_minutes,
          early_checkin_minutes,
          enforce_time_window,
          require_daily_pin,
          is_active,
          is_default
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        RETURNING id`,
        [
          'staff-training-2026',
          'خولی پەرەپێدانی تواناکان و کارامەیی کارمەندان',
          'Staff Development & Excellence Training',
          'خولێکی ڕاهێنانی ٣ ڕۆژە تایبەت بە هەموو کارمەندان. تکایە ڕۆژانە لە کاتی دیاریکراودا لە ڕێگەی سکانکردنی QR کۆدەوە ئامادەبوونی خۆت تۆمار بکە.',
          '3-day staff development training course. Please scan the QR code daily at the scheduled start time to record your attendance.',
          'هۆڵی سەرەکی کۆنفرانس',
          'Main Conference Hall',
          'ستافی ڕاهێنان',
          'Asia/Baghdad',
          15,
          60,
          false,
          false,
          true,
          true,
        ]
      );

      const courseId = courseRes.rows[0].id;
      const days = [
        { day: 1, ku: 'ڕۆژی یەکەم', en: 'Day 1', date: getBaghdadDateOffset(0) },
        { day: 2, ku: 'ڕۆژی دووەم', en: 'Day 2', date: getBaghdadDateOffset(1) },
        { day: 3, ku: 'ڕۆژی سێیەم', en: 'Day 3', date: getBaghdadDateOffset(2) },
      ];

      for (const d of days) {
        await client.query(
          `INSERT INTO public.course_sessions (
            course_id, day_number, title_ku, title_en, session_date, start_time, end_time, is_open
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [courseId, d.day, d.ku, d.en, d.date, '09:00:00', '13:00:00', d.day === 1]
        );
      }
      console.log('Seeded default 3-day course: staff-training-2026');
    } else {
      console.log('Courses already exist, skipping initial seed.');
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
