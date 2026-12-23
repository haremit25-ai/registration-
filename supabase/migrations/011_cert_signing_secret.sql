-- Shared certificate signing secret so links generated locally and on Vercel verify uniformly
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS cert_signing_secret text;

