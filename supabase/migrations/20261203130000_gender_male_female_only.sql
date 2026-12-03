-- Gender is male or female only across the platform (college policy).
-- Earlier schema also allowed 'other' and 'prefer_not_to_say'. Any such value left
-- in existing rows is cleared to NULL (unknown) so the new constraint can apply;
-- the admin can then set the correct value from the student/instructor profile.
-- NULL stays allowed where it was (records created before the admission forms).

update public.profiles set gender = null where gender is not null and gender not in ('male', 'female');
update public.admission_records set gender = null
 where gender is not null and gender not in ('male', 'female') and status <> 'registered';
update public.instructor_admission_records set gender = null where gender is not null and gender not in ('male', 'female');

-- Registered admission records must keep a gender (admission_records_registered_complete),
-- so they cannot be cleared: if any still has another value, stop and let a person fix it.
do $$
begin
  if exists (
    select 1 from public.admission_records
     where status = 'registered' and gender is not null and gender not in ('male', 'female')
  ) then
    raise exception 'Registered admission records still use a gender other than male/female. Fix them before applying this migration.';
  end if;
end $$;

alter table public.profiles drop constraint if exists profiles_gender_check;
alter table public.profiles
  add constraint profiles_gender_check check (gender is null or gender in ('male', 'female'));

alter table public.admission_records drop constraint if exists admission_records_gender_check;
alter table public.admission_records
  add constraint admission_records_gender_check check (gender is null or gender in ('male', 'female'));

alter table public.instructor_admission_records drop constraint if exists instructor_admission_records_gender_check;
alter table public.instructor_admission_records
  add constraint instructor_admission_records_gender_check check (gender is null or gender in ('male', 'female'));
