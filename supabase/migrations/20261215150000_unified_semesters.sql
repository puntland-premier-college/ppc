-- One semester model.
--
-- Academic Management → Semesters (public.semesters, one row per academic year + semester
-- number) is the only list of semesters. A programme's curriculum places each course in a
-- semester NUMBER (program_courses.semester_number), and that number is the same
-- semesters.semester_number: curriculum "Semester 3" is Semester 3 of whichever academic year
-- the student is in.
--
-- When a student is enrolled (enrollments.program_id + semester_id, status active), the database
-- now makes sure every active curriculum course of that semester number has an offering in that
-- semester and enrolls the student in it. The same happens when a course is added to (or moved
-- into) a curriculum semester that already has enrolled students, and when an offering is opened.
-- Doing it in the database means every path (registration, admin enrollment, curriculum edits)
-- behaves the same.
--
-- Offerings created this way have no instructor yet, so course_offerings.instructor_id becomes
-- nullable; admins assign the instructor afterwards. Short courses are skipped, as before.
-- Nothing is deleted or moved; existing offerings and enrollments are kept.

-- 1. Offerings may exist before an instructor is assigned -----------------------------------
alter table public.course_offerings alter column instructor_id drop not null;

-- At most one unassigned offering per course + programme + semester.
create unique index if not exists course_offerings_unassigned_key
  on public.course_offerings (course_id, program_id, semester_id)
  where instructor_id is null;

comment on column public.course_offerings.instructor_id is
  'Teaching instructor; null until an admin assigns one (offerings opened automatically from the curriculum).';

-- 2. Core: open a programme semester for its enrolled students -------------------------------
create or replace function public.sync_program_semester(p_program_id uuid, p_semester_id uuid)
returns void
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_number integer;
  v_type text;
begin
  if p_program_id is null or p_semester_id is null then
    return;
  end if;

  select s.semester_number into v_number from public.semesters s where s.id = p_semester_id;
  select p.program_type into v_type from public.programs p where p.id = p_program_id;
  if v_number is null or v_type is null or v_type = 'short_course' then
    return;
  end if;

  -- Only open offerings when someone is actually enrolled in this programme semester.
  if exists (
    select 1 from public.enrollments e
    where e.program_id = p_program_id and e.semester_id = p_semester_id and e.status = 'active'
  ) then
    insert into public.course_offerings (course_id, program_id, semester_id, instructor_id, status)
    select pc.course_id, p_program_id, p_semester_id, null, 'active'
    from public.program_courses pc
    join public.courses c on c.id = pc.course_id
    where pc.program_id = p_program_id
      and pc.semester_number = v_number
      and c.status = 'active'
      and not exists (
        select 1 from public.course_offerings o
        where o.course_id = pc.course_id
          and o.program_id = p_program_id
          and o.semester_id = p_semester_id
          and o.status <> 'cancelled'
      )
    on conflict do nothing;
  end if;

  insert into public.course_enrollments (enrollment_id, course_offering_id, status)
  select e.id, o.id, 'enrolled'
  from public.enrollments e
  join public.course_offerings o
    on o.program_id = e.program_id and o.semester_id = e.semester_id
  where e.program_id = p_program_id
    and e.semester_id = p_semester_id
    and e.status = 'active'
    and o.status = 'active'
  on conflict (enrollment_id, course_offering_id) do nothing;
end;
$$;

comment on function public.sync_program_semester(uuid, uuid) is
  'Opens the curriculum courses of a programme semester (offerings) for its active students and enrolls them. Idempotent.';

revoke all on function public.sync_program_semester(uuid, uuid) from public;
revoke all on function public.sync_program_semester(uuid, uuid) from anon, authenticated;
grant execute on function public.sync_program_semester(uuid, uuid) to service_role;

-- 3. Triggers ---------------------------------------------------------------------------------
-- 3a. Student enrolled / moved to a semester / reactivated.
create or replace function public.trg_enrollments_sync_semester()
returns trigger
language plpgsql
security definer
set search_path to public, pg_temp
as $$
begin
  if new.status = 'active' and new.semester_id is not null and new.program_id is not null then
    perform public.sync_program_semester(new.program_id, new.semester_id);
  end if;
  return null;
end;
$$;

revoke all on function public.trg_enrollments_sync_semester() from public, anon, authenticated;

drop trigger if exists enrollments_sync_semester on public.enrollments;
create trigger enrollments_sync_semester
  after insert or update of status, semester_id, program_id on public.enrollments
  for each row execute function public.trg_enrollments_sync_semester();

-- 3b. Course added to, or moved into, a curriculum semester.
create or replace function public.trg_program_courses_sync_semester()
returns trigger
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  r record;
begin
  if new.semester_number is null then
    return null;
  end if;
  for r in
    select distinct e.semester_id
    from public.enrollments e
    join public.semesters s on s.id = e.semester_id
    where e.program_id = new.program_id
      and e.status = 'active'
      and s.semester_number = new.semester_number
  loop
    perform public.sync_program_semester(new.program_id, r.semester_id);
  end loop;
  return null;
end;
$$;

revoke all on function public.trg_program_courses_sync_semester() from public, anon, authenticated;

drop trigger if exists program_courses_sync_semester on public.program_courses;
create trigger program_courses_sync_semester
  after insert or update of semester_number on public.program_courses
  for each row execute function public.trg_program_courses_sync_semester();

-- 3c. Offering opened (manually, or by 2.) → enroll the programme semester's students.
create or replace function public.trg_course_offerings_enroll()
returns trigger
language plpgsql
security definer
set search_path to public, pg_temp
as $$
begin
  if new.status = 'active' then
    insert into public.course_enrollments (enrollment_id, course_offering_id, status)
    select e.id, new.id, 'enrolled'
    from public.enrollments e
    where e.program_id = new.program_id
      and e.semester_id = new.semester_id
      and e.status = 'active'
    on conflict (enrollment_id, course_offering_id) do nothing;
  end if;
  return null;
end;
$$;

revoke all on function public.trg_course_offerings_enroll() from public, anon, authenticated;

drop trigger if exists course_offerings_enroll on public.course_offerings;
create trigger course_offerings_enroll
  after insert or update of status on public.course_offerings
  for each row execute function public.trg_course_offerings_enroll();

-- 4. Backfill: open every programme semester that already has active students -----------------
do $$
declare
  r record;
begin
  for r in
    select distinct e.program_id, e.semester_id
    from public.enrollments e
    where e.status = 'active' and e.semester_id is not null
  loop
    perform public.sync_program_semester(r.program_id, r.semester_id);
  end loop;
end $$;
