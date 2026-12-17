-- Manageable list of organization departments for the check-in form
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

INSERT INTO public.departments (name)
SELECT v.name
FROM (
  VALUES
    ('کارگێڕی و سەرچاوە مرۆییەکان (HR)'),
    ('تەکنەلۆژیای زانیاری (IT)'),
    ('ژمێریاری و دارایی'),
    ('پەیوەندییەکان و ڕاگەیاندن'),
    ('کاروباری یاسایی'),
    ('خزمەتگوزاری و لۆجستیک')
) AS v(name)
WHERE NOT EXISTS (SELECT 1 FROM public.departments);

