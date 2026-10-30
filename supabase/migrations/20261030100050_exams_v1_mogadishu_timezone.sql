-- PPC Exams V1 — interpret exam wall-clock times as Africa/Mogadishu (UTC+3).
-- Forward-only. Does not edit 100000–100040. Does not rewrite exam rows.
-- Fixed shared closing time (100040) continues to use exam_window_opens_at + duration.

create or replace function public.exam_window_opens_at(p_exam public.exams)
returns timestamptz
language sql
immutable
set search_path to public, pg_temp
as $$
  select case
    when p_exam.exam_date is not null and p_exam.start_time is not null then
      ((p_exam.exam_date + p_exam.start_time) at time zone 'Africa/Mogadishu')
    else null
  end;
$$;

comment on function public.exam_window_opens_at(public.exams) is
  'Returns the exam open instant. exams.exam_date + start_time are Africa/Mogadishu wall-clock values (no DST). Incomplete draft schedules return null.';

revoke all on function public.exam_window_opens_at(public.exams) from public;
grant execute on function public.exam_window_opens_at(public.exams) to authenticated, service_role;
