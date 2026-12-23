-- Add Meta WhatsApp Cloud API config, public shared files storage, and WhatsApp dispatch logs

ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id text,
  ADD COLUMN IF NOT EXISTS whatsapp_access_token text,
  ADD COLUMN IF NOT EXISTS whatsapp_default_template text;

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

ALTER TABLE public.shared_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;

