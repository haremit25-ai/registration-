-- Multi-admin login accounts table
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

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Migrate existing primary admin from admin_settings if present
INSERT INTO public.admin_users (username, display_name, password_hash, role)
SELECT
  COALESCE(NULLIF(lower(regexp_replace(admin_name, '\s+', '', 'g')), ''), 'admin'),
  admin_name,
  password_hash,
  'super_admin'
FROM public.admin_settings
WHERE id = 1
ON CONFLICT (username) DO NOTHING;

