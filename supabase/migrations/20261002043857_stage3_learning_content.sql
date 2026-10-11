-- PPC Stage 3 — Learning Content
-- Tables: course_modules, lessons, lesson_materials
-- Content belongs to reusable courses (not course_offerings).
-- Preserves Stages 1–2. No seed data. No RLS policies.
-- Reuses public.set_updated_at() from Stage 1.

-- ---------------------------------------------------------------------------
-- 1. course_modules
-- ---------------------------------------------------------------------------
create table public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null
    references public.courses (id) on delete restrict,
  title text not null,
  description text,
  sort_order integer not null default 1
    check (sort_order > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, sort_order)
);

-- UNIQUE (course_id, sort_order) indexes (course_id) and (course_id, sort_order)

create trigger course_modules_set_updated_at
  before update on public.course_modules
  for each row
  execute function public.set_updated_at();

comment on table public.course_modules is 'Modules organizing lessons within a reusable course definition.';

-- ---------------------------------------------------------------------------
-- 2. lessons
-- ---------------------------------------------------------------------------
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null
    references public.course_modules (id) on delete restrict,
  title text not null,
  lesson_type text not null
    check (lesson_type in ('video', 'pdf', 'written', 'mixed')),
  description text,
  sort_order integer not null default 1
    check (sort_order > 0),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (module_id, sort_order)
);

-- UNIQUE (module_id, sort_order) indexes module_id lookups
create index lessons_is_published_idx on public.lessons (is_published);

create trigger lessons_set_updated_at
  before update on public.lessons
  for each row
  execute function public.set_updated_at();

comment on table public.lessons is 'Individual lessons inside a course module; ordering is module-scoped.';

-- ---------------------------------------------------------------------------
-- 3. lesson_materials
-- ---------------------------------------------------------------------------
create table public.lesson_materials (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null
    references public.lessons (id) on delete restrict,
  title text not null,
  material_type text not null
    check (material_type in ('video', 'pdf', 'document', 'file', 'external_link', 'text')),
  file_url text,
  external_url text,
  content text,
  sort_order integer not null default 1
    check (sort_order > 0),
  is_required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lesson_id, sort_order),
  -- At least one content source must be present (non-blank)
  constraint lesson_materials_has_source check (
    (file_url is not null and length(btrim(file_url)) > 0)
    or (external_url is not null and length(btrim(external_url)) > 0)
    or (content is not null and length(btrim(content)) > 0)
  ),
  -- Type-aligned source consistency (practical, not over-engineered)
  constraint lesson_materials_source_matches_type check (
    (
      material_type = 'text'
      and content is not null
      and length(btrim(content)) > 0
    )
    or (
      material_type = 'external_link'
      and external_url is not null
      and length(btrim(external_url)) > 0
    )
    or (
      material_type in ('pdf', 'document', 'file')
      and file_url is not null
      and length(btrim(file_url)) > 0
    )
    or (
      material_type = 'video'
      and (
        (file_url is not null and length(btrim(file_url)) > 0)
        or (external_url is not null and length(btrim(external_url)) > 0)
      )
    )
  )
);

-- UNIQUE (lesson_id, sort_order) indexes lesson_id lookups

create trigger lesson_materials_set_updated_at
  before update on public.lesson_materials
  for each row
  execute function public.set_updated_at();

comment on table public.lesson_materials is 'Lesson resources (URLs/text only — no binary blobs in Postgres).';
comment on column public.lesson_materials.file_url is 'Storage object URL (e.g. Supabase Storage); not binary data.';
comment on column public.lesson_materials.external_url is 'External hosting or link URL.';
comment on column public.lesson_materials.content is 'Inline text when material_type = text.';

-- ---------------------------------------------------------------------------
-- Lock-down (Stages 1–2 pattern: RLS on, no policies, revoke API grants)
-- ---------------------------------------------------------------------------
alter table public.course_modules enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_materials enable row level security;

revoke all on table public.course_modules from anon, authenticated;
revoke all on table public.lessons from anon, authenticated;
revoke all on table public.lesson_materials from anon, authenticated;
