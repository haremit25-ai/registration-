-- Add configurable Vercel site URL and course hero custom info boxes & up to 3 logos
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS site_url text;

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS extra_info_boxes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS logos jsonb NOT NULL DEFAULT '[]'::jsonb;

