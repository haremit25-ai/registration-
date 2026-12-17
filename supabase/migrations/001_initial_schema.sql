-- Training Course Attendance & QR Check-in System
-- Initial PostgreSQL / Supabase Schema

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Admin configuration (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.admin_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  admin_name text NOT NULL DEFAULT 'Admin',
  password_hash text NOT NULL,
  organization_name_ku text NOT NULL DEFAULT 'سیستەمی تۆمارکردنی ئامادەبووانی خول',
  organization_name_en text NOT NULL DEFAULT 'Training Attendance System',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Courses (supports 3-day courses and future courses)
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
  timezone text NOT NULL DEFAULT 'Asia/Baghdad',
  grace_period_minutes integer NOT NULL DEFAULT 15 CHECK (grace_period_minutes >= 0 AND grace_period_minutes <= 180),
  early_checkin_minutes integer NOT NULL DEFAULT 60 CHECK (early_checkin_minutes >= 0 AND early_checkin_minutes <= 360),
  enforce_time_window boolean NOT NULL DEFAULT false,
  require_daily_pin boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Guarantee at most one default course at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_single_default
  ON public.courses (is_default)
  WHERE is_default = true;

-- 3. Course Sessions (Day 1, Day 2, Day 3, ...)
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
  UNIQUE (course_id, day_number),
  UNIQUE (course_id, session_date)
);

CREATE INDEX IF NOT EXISTS idx_course_sessions_course_date
  ON public.course_sessions (course_id, session_date);

-- 4. Employees directory (deduplicated by normalized phone / employee ID)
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

-- 5. Daily Attendance Records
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

-- 6. Enable Row Level Security (strict server-side access via Service Role / Postgres pool)
ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

