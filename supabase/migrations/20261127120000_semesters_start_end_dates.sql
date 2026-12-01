-- Optional semester calendar dates (suggestions today; persistence after apply).
-- Forward-only. Requires explicit approval before Cloud apply.
--
-- Context:
--   Create Semester UI suggests start/end from the parent academic year span.
--   public.semesters currently has no date columns, so dates cannot be stored.
--
-- This migration:
--   - Adds nullable start_date / end_date
--   - Adds CHECK (end_date > start_date) when both set
--   - Grants authenticated INSERT/UPDATE on the new columns (admin RLS unchanged)
--
-- Out of scope: data backfill, DELETE, anon grants, academic_years changes.

alter table public.semesters
  add column if not exists start_date date,
  add column if not exists end_date date;

alter table public.semesters
  drop constraint if exists semesters_date_order;

alter table public.semesters
  add constraint semesters_date_order
  check (
    start_date is null
    or end_date is null
    or end_date > start_date
  );

comment on column public.semesters.start_date is
  'Optional semester start (suggested from academic year; admin-editable).';
comment on column public.semesters.end_date is
  'Optional semester end (suggested from academic year; admin-editable).';

grant insert (start_date, end_date) on table public.semesters to authenticated;
grant update (start_date, end_date) on table public.semesters to authenticated;
