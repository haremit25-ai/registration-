-- Add certificate template, typography, logos, and electronic signature configuration to courses
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS certificate_config jsonb NOT NULL DEFAULT '{}'::jsonb;

