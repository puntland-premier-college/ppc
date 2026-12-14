-- Program curriculum: place each program course in a curriculum semester.
--
-- courses stays the master record. program_courses is the program-specific assignment,
-- so one course can sit in different semesters (and with a different type) in
-- different programs without duplicating the master row.
--
-- Curriculum semesters are program-relative (Semester 1..N of the programme). They are
-- not rows of public.semesters, which are calendar terms inside an academic year.
--
-- Additive only. Existing ids and rows are kept. RLS policies are unchanged
-- (writes stay is_admin()); only the new columns get the same column grants the
-- existing ones have.

alter table public.program_courses
  add column if not exists semester_number integer,
  add column if not exists course_type text;

alter table public.program_courses
  drop constraint if exists program_courses_semester_number_check;
alter table public.program_courses
  add constraint program_courses_semester_number_check
  check (semester_number is null or semester_number between 1 and 12);

alter table public.program_courses
  drop constraint if exists program_courses_course_type_check;
alter table public.program_courses
  add constraint program_courses_course_type_check
  check (course_type is null or course_type in ('core', 'elective', 'practical'));

comment on column public.program_courses.semester_number is
  'Curriculum semester (1..N) of this course within the programme; null = not yet placed.';
comment on column public.program_courses.course_type is
  'Programme-specific course type (core / elective / practical); null = use courses.course_type.';

create index if not exists program_courses_program_semester_idx
  on public.program_courses (program_id, semester_number, sort_order);

alter table public.programs
  add column if not exists semester_count integer;

alter table public.programs
  drop constraint if exists programs_semester_count_check;
alter table public.programs
  add constraint programs_semester_count_check
  check (semester_count is null or semester_count between 1 and 12);

comment on column public.programs.semester_count is
  'Number of curriculum semesters in the programme (drives the curriculum view).';

grant insert (semester_number, course_type) on table public.program_courses to authenticated;
grant update (semester_number, course_type) on table public.program_courses to authenticated;
grant insert (semester_count) on table public.programs to authenticated;
grant update (semester_count) on table public.programs to authenticated;

-- Backfill: Diploma in Nursing (DN) curriculum, six semesters. Ids are untouched.
update public.programs
set semester_count = 6
where code = 'DN' and semester_count is null;

with placement(code, semester_number, course_type) as (
  values
    ('DN101', 1, 'core'), ('DN102', 1, 'core'), ('DN103', 1, 'core'),
    ('DN104', 1, 'practical'), ('DN105', 1, 'core'), ('DN106', 1, 'core'),
    ('DN107', 2, 'core'), ('DN108', 2, 'core'), ('DN109', 2, 'core'),
    ('DN110', 2, 'core'), ('DN111', 2, 'practical'), ('DN112', 2, 'core'),
    ('DN113', 3, 'core'), ('DN114', 3, 'core'), ('DN115', 3, 'core'),
    ('DN116', 3, 'core'), ('DN117', 3, 'core'), ('DN118', 3, 'practical'),
    ('DN119', 4, 'core'), ('DN120', 4, 'core'), ('DN121', 4, 'core'),
    ('DN122', 4, 'core'), ('DN123', 4, 'core'), ('DN124', 4, 'practical'),
    ('DN125', 5, 'core'), ('DN126', 5, 'core'), ('DN127', 5, 'core'),
    ('DN128', 5, 'core'), ('DN129', 5, 'core'),
    ('DN130', 6, 'core'), ('DN131', 6, 'core'), ('DN132', 6, 'core'),
    ('DN133', 6, 'core')
)
update public.program_courses pc
set semester_number = p.semester_number,
    course_type = p.course_type
from placement p
join public.courses c on c.code = p.code
join public.programs pr on pr.code = 'DN'
where pc.course_id = c.id
  and pc.program_id = pr.id
  and pc.semester_number is null;
