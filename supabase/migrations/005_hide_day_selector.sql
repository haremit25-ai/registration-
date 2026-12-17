-- Allow admin to hide the day selector cards on the employee check-in page
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS hide_day_selector boolean NOT NULL DEFAULT false;

