-- PPC Phase 2 — Program ↔ Course curriculum mapping.
-- Preserves global courses catalog. Does not add program_id to courses.
-- Does not auto-create course_offerings.
-- NOT APPLIED: keep unapplied until explicit Cloud approval.
--
-- Cloud data was reset; no offering-based seed is required.

create table public.program_courses (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null
    references public.programs (id) on delete restrict,
  course_id uuid not null
    references public.courses (id) on delete restrict,
  is_required boolean not null default true,
  sort_order integer not null default 0
    check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint program_courses_program_course_key unique (program_id, course_id)
);

create index program_courses_program_id_idx on public.program_courses (program_id);
create index program_courses_course_id_idx on public.program_courses (course_id);

create trigger program_courses_set_updated_at
  before update on public.program_courses
  for each row
  execute function public.set_updated_at();

comment on table public.program_courses is
  'Curriculum membership: which catalog courses belong to which program. Offerings remain semester-scoped.';
comment on column public.program_courses.is_required is
  'true = required course in curriculum; false = elective.';
comment on column public.program_courses.sort_order is
  'Display/curriculum ordering within a program (0-based).';
