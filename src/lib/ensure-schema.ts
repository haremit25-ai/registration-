import { getPool } from './db';

let schemaVerified = false;
let inflight: Promise<void> | null = null;

const SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.admin_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  admin_name text NOT NULL DEFAULT 'Admin',
  password_hash text NOT NULL,
  organization_name_ku text NOT NULL DEFAULT 'سیستەمی تۆمارکردنی ئامادەبووانی خول',
  organization_name_en text NOT NULL DEFAULT 'Training Attendance System',
  site_url text,
  whatsapp_phone_number_id text,
  whatsapp_access_token text,
  whatsapp_default_template text,
  cert_signing_secret text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS site_url text,
  ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id text,
  ADD COLUMN IF NOT EXISTS whatsapp_access_token text,
  ADD COLUMN IF NOT EXISTS whatsapp_default_template text,
  ADD COLUMN IF NOT EXISTS cert_signing_secret text;

CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_users_username
  ON public.admin_users (lower(username));

CREATE TABLE IF NOT EXISTS public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title_ku text NOT NULL,
  title_en text,
  description_ku text,
  description_en text,
  location_ku text,
  location_en text,
  instructor_name text,
  instructor_name_en text,
  timezone text NOT NULL DEFAULT 'Asia/Baghdad',
  grace_period_minutes integer NOT NULL DEFAULT 15 CHECK (grace_period_minutes >= 0 AND grace_period_minutes <= 180),
  early_checkin_minutes integer NOT NULL DEFAULT 60 CHECK (early_checkin_minutes >= 0 AND early_checkin_minutes <= 360),
  enforce_time_window boolean NOT NULL DEFAULT false,
  require_daily_pin boolean NOT NULL DEFAULT false,
  hide_day_selector boolean NOT NULL DEFAULT false,
  extra_info_boxes jsonb NOT NULL DEFAULT '[]'::jsonb,
  logos jsonb NOT NULL DEFAULT '[]'::jsonb,
  certificate_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS hide_day_selector boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS instructor_name_en text,
  ADD COLUMN IF NOT EXISTS extra_info_boxes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS logos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS certificate_config jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_single_default
  ON public.courses (is_default)
  WHERE is_default = true;

CREATE TABLE IF NOT EXISTS public.course_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  day_number integer NOT NULL CHECK (day_number >= 1 AND day_number <= 30),
  title_ku text NOT NULL,
  title_en text,
  session_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  daily_pin text,
  is_open boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, day_number)
);

ALTER TABLE public.course_sessions
  DROP CONSTRAINT IF EXISTS course_sessions_course_id_session_date_key;

CREATE INDEX IF NOT EXISTS idx_course_sessions_course_date
  ON public.course_sessions (course_id, session_date);

CREATE TABLE IF NOT EXISTS public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_key text NOT NULL UNIQUE,
  full_name text NOT NULL,
  department text NOT NULL,
  phone text NOT NULL,
  employee_code text,
  job_title text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_employees_phone ON public.employees (phone);
CREATE INDEX IF NOT EXISTS idx_employees_code ON public.employees (employee_code);

CREATE TABLE IF NOT EXISTS public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.course_sessions(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  full_name_snapshot text NOT NULL,
  department_snapshot text NOT NULL,
  phone_snapshot text NOT NULL,
  employee_code_snapshot text,
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'on_time' CHECK (status IN ('on_time', 'late', 'excused')),
  minutes_late integer NOT NULL DEFAULT 0 CHECK (minutes_late >= 0),
  check_in_method text NOT NULL DEFAULT 'qr' CHECK (check_in_method IN ('qr', 'manual_admin')),
  user_agent text,
  notes text,
  UNIQUE (session_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_course ON public.attendance_records (course_id, checked_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON public.attendance_records (session_id, checked_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_employee ON public.attendance_records (employee_id);

CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  name_en text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS name_en text;

CREATE TABLE IF NOT EXISTS public.shared_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes >= 0),
  file_data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  phone text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('whatsapp_web', 'cloud_api')),
  payload_type text NOT NULL CHECK (payload_type IN ('certificate', 'file', 'text')),
  status text NOT NULL CHECK (status IN ('sent', 'opened', 'failed')),
  external_message_id text,
  error_message text,
  sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_course
  ON public.whatsapp_logs (course_id, sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_employee
  ON public.whatsapp_logs (employee_id);

ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;

INSERT INTO public.departments (name, name_en)
SELECT v.name, v.name_en
FROM (
  VALUES
    ('کارگێڕی و سەرچاوە مرۆییەکان (HR)', 'Administration & Human Resources (HR)'),
    ('تەکنەلۆژیای زانیاری (IT)', 'Information Technology (IT)'),
    ('ژمێریاری و دارایی', 'Accounting & Finance'),
    ('پەیوەندییەکان و ڕاگەیاندن', 'Communications & Media'),
    ('کاروباری یاسایی', 'Legal Affairs'),
    ('خزمەتگوزاری و لۆجستیک', 'Services & Logistics')
) AS v(name, name_en)
WHERE NOT EXISTS (SELECT 1 FROM public.departments);

UPDATE public.departments SET name_en = 'Administration & Human Resources (HR)'
  WHERE name = 'کارگێڕی و سەرچاوە مرۆییەکان (HR)' AND name_en IS NULL;
UPDATE public.departments SET name_en = 'Information Technology (IT)'
  WHERE name = 'تەکنەلۆژیای زانیاری (IT)' AND name_en IS NULL;
UPDATE public.departments SET name_en = 'Accounting & Finance'
  WHERE name = 'ژمێریاری و دارایی' AND name_en IS NULL;
UPDATE public.departments SET name_en = 'Communications & Media'
  WHERE name = 'پەیوەندییەکان و ڕاگەیاندن' AND name_en IS NULL;
UPDATE public.departments SET name_en = 'Legal Affairs'
  WHERE name = 'کاروباری یاسایی' AND name_en IS NULL;
UPDATE public.departments SET name_en = 'Services & Logistics'
  WHERE name = 'خزمەتگوزاری و لۆجستیک' AND name_en IS NULL;

INSERT INTO public.admin_users (username, display_name, password_hash, role)
SELECT
  COALESCE(NULLIF(lower(regexp_replace(admin_name, '\\s+', '', 'g')), ''), 'admin'),
  admin_name,
  password_hash,
  'super_admin'
FROM public.admin_settings
WHERE id = 1
ON CONFLICT (username) DO NOTHING;

DO $$
DECLARE
  v_course_id uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Baghdad')::date;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.courses) THEN
    INSERT INTO public.courses (
      slug, title_ku, title_en, description_ku, description_en,
      location_ku, location_en, instructor_name, timezone,
      grace_period_minutes, early_checkin_minutes, enforce_time_window,
      require_daily_pin, is_active, is_default
    ) VALUES (
      'staff-training-2026',
      'خولی پەرەپێدانی تواناکان و کارامەیی کارمەندان',
      'Staff Development & Excellence Training',
      'خولێکی ڕاهێنانی ٣ ڕۆژە تایبەت بە هەموو کارمەندان. تکایە ڕۆژانە لە کاتی دیاریکراودا لە ڕێگەی سکانکردنی QR کۆدەوە ئامادەبوونی خۆت تۆمار بکە.',
      '3-day staff development training course. Please scan the QR code daily at the scheduled start time to record your attendance.',
      'هۆڵی سەرەکی کۆنفرانس',
      'Main Conference Hall',
      'ستافی ڕاهێنان',
      'Asia/Baghdad',
      15, 60, false, false, true, true
    )
    RETURNING id INTO v_course_id;

    INSERT INTO public.course_sessions (course_id, day_number, title_ku, title_en, session_date, start_time, end_time, is_open)
    VALUES
      (v_course_id, 1, 'ڕۆژی یەکەم', 'Day 1', v_today, '09:00:00', '13:00:00', true),
      (v_course_id, 2, 'ڕۆژی دووەم', 'Day 2', v_today + 1, '09:00:00', '13:00:00', false),
      (v_course_id, 3, 'ڕۆژی سێیەم', 'Day 3', v_today + 2, '09:00:00', '13:00:00', false);
  END IF;
END $$;
`;

export function isUndefinedTableError(error: unknown): boolean {
  return isSchemaDriftError(error);
}

export function isSchemaDriftError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  const code = (error as { code?: string }).code;
  return code === '42P01' || code === '42703';
}

/**
 * Ensures tables and initial seed exist on a freshly connected Supabase database.
 * Uses an advisory transaction lock to prevent concurrent DDL races.
 */
export async function ensureSchemaReady(): Promise<void> {
  if (schemaVerified) return;
  if (inflight) return inflight;

  inflight = (async () => {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(94827163)');
      await client.query(SCHEMA_SQL);
      await client.query('COMMIT');
      schemaVerified = true;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
      inflight = null;
    }
  })();

  return inflight;
}

