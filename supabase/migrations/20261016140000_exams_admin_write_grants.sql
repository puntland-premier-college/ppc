-- Admin/instructor authenticated grants for public.exams and public.exam_results.
-- Forward-only. Not applied by the Exams UI task — requires explicit approval.
--
-- Context:
--   Stage 6 revoked ALL from authenticated. RLS Phase 4 added policies but no GRANTs.
--   learning_path grants never included exams / exam_results.
--   Without SELECT/INSERT/UPDATE, PostgREST returns privilege_deny before RLS.
--
-- RLS remains the access boundary:
--   exams: admin all; instructor assigned offering; student enrolled (non-draft/cancelled)
--   exam_results: admin all; instructor update/select on assigned; student own published
--
-- Out of scope: anon, DELETE, finance.
-- course_offering_id is insert-only (immutable after create).

grant select on table public.exams to authenticated;
grant select on table public.exam_results to authenticated;

grant insert (
  course_offering_id,
  title,
  exam_type,
  exam_date,
  start_time,
  duration_minutes,
  max_score,
  instructions,
  status
)
  on table public.exams
  to authenticated;

grant update (
  title,
  exam_type,
  exam_date,
  start_time,
  duration_minutes,
  max_score,
  instructions,
  status
)
  on table public.exams
  to authenticated;

grant insert (
  exam_id,
  student_id,
  score,
  grade,
  remarks,
  status,
  published_at
)
  on table public.exam_results
  to authenticated;

grant update (
  score,
  grade,
  remarks,
  status,
  published_at
)
  on table public.exam_results
  to authenticated;
