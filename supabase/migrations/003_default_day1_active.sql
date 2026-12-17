-- Ensure the initial default course starts with only Day 1 active
-- (only applies if Days 2+ have zero attendance records yet)
UPDATE public.course_sessions cs
SET is_open = (cs.day_number = 1)
FROM public.courses c
WHERE cs.course_id = c.id
  AND c.slug = 'staff-training-2026'
  AND NOT EXISTS (
    SELECT 1
    FROM public.attendance_records ar
    JOIN public.course_sessions s2 ON s2.id = ar.session_id
    WHERE s2.course_id = c.id AND s2.day_number > 1
  );

