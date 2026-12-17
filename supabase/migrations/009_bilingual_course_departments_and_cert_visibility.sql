-- Add English fields for course instructor and departments
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS instructor_name_en text;

ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS name_en text;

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

