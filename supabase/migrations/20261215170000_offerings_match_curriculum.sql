-- Course offerings must agree with the programme curriculum (one source of truth for semesters).
--
-- An offering places a course of a programme in an academic-year semester (public.semesters).
-- The curriculum (program_courses.semester_number) says which semester number that course
-- belongs to. Before this, the admin "Add Course" / "Assign instructor" forms could open an
-- offering in any semester, so the curriculum and the semester pages disagreed.
--
-- BEFORE insert/update: reject an offering whose semester number differs from the curriculum.
-- AFTER  insert/update: if the course is not in the programme curriculum yet, add it in that
--   semester; if it is there without a semester, place it. (AFTER, so the offering row already
--   exists when the curriculum trigger runs sync_program_semester and nothing is duplicated.)
-- Messages start with "PPC: " so the app can show them as-is.

create or replace function public.trg_course_offerings_check_curriculum()
returns trigger
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_number integer;
  v_planned integer;
  v_code text;
  v_program text;
begin
  select s.semester_number into v_number from public.semesters s where s.id = new.semester_id;
  select pc.semester_number into v_planned
    from public.program_courses pc
   where pc.program_id = new.program_id and pc.course_id = new.course_id;

  if v_number is not null and v_planned is not null and v_planned <> v_number then
    select c.code into v_code from public.courses c where c.id = new.course_id;
    select p.name into v_program from public.programs p where p.id = new.program_id;
    raise exception using
      errcode = 'P0001',
      message = format(
        'PPC: %s is in Semester %s of the %s curriculum. Choose a Semester %s, or move the course in the curriculum first.',
        v_code, v_planned, v_program, v_planned
      );
  end if;
  return new;
end;
$$;

revoke all on function public.trg_course_offerings_check_curriculum() from public, anon, authenticated;

drop trigger if exists course_offerings_check_curriculum on public.course_offerings;
create trigger course_offerings_check_curriculum
  before insert or update of course_id, program_id, semester_id on public.course_offerings
  for each row execute function public.trg_course_offerings_check_curriculum();

create or replace function public.trg_course_offerings_place_in_curriculum()
returns trigger
language plpgsql
security definer
set search_path to public, pg_temp
as $$
declare
  v_number integer;
  v_link_id uuid;
  v_planned integer;
begin
  select s.semester_number into v_number from public.semesters s where s.id = new.semester_id;
  if v_number is null then
    return null;
  end if;

  select pc.id, pc.semester_number into v_link_id, v_planned
    from public.program_courses pc
   where pc.program_id = new.program_id and pc.course_id = new.course_id;

  if v_link_id is null then
    insert into public.program_courses (program_id, course_id, semester_number, is_required, sort_order)
    values (
      new.program_id,
      new.course_id,
      v_number,
      true,
      coalesce((select max(sort_order) from public.program_courses where program_id = new.program_id), 0) + 1
    )
    on conflict (program_id, course_id) do nothing;
  elsif v_planned is null then
    update public.program_courses set semester_number = v_number where id = v_link_id;
  end if;
  return null;
end;
$$;

revoke all on function public.trg_course_offerings_place_in_curriculum() from public, anon, authenticated;

drop trigger if exists course_offerings_place_in_curriculum on public.course_offerings;
create trigger course_offerings_place_in_curriculum
  after insert or update of course_id, program_id, semester_id on public.course_offerings
  for each row execute function public.trg_course_offerings_place_in_curriculum();

-- Existing offerings: place unplaced curriculum courses from them (no data is moved or removed).
update public.program_courses pc
set semester_number = s.semester_number
from public.course_offerings o
join public.semesters s on s.id = o.semester_id
where pc.semester_number is null
  and pc.program_id = o.program_id
  and pc.course_id = o.course_id
  and o.status <> 'cancelled';
