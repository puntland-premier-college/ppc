-- PPC Live Classes — authenticated GRANTs for existing Stage 7 / RLS Phase 5.
-- Forward-only. Does NOT change RLS policies, schema, or triggers.
-- Policies already exist; Stage 7 revoked API grants and they were never restored in production.

grant select on table public.live_classes to authenticated;
grant select on table public.attendance_records to authenticated;

grant insert (
  course_offering_id,
  instructor_id,
  title,
  scheduled_date,
  start_time,
  end_time,
  meet_url,
  status
)
  on table public.live_classes
  to authenticated;

grant update (
  title,
  scheduled_date,
  start_time,
  end_time,
  meet_url,
  status
)
  on table public.live_classes
  to authenticated;

-- instructor_id / course_offering_id remain immutable via RLS with check + triggers.
-- No DELETE grant (policies intentionally omit DELETE).

grant insert (
  live_class_id,
  student_id,
  status,
  joined_at,
  left_at
)
  on table public.attendance_records
  to authenticated;

grant update (
  status,
  joined_at,
  left_at
)
  on table public.attendance_records
  to authenticated;
