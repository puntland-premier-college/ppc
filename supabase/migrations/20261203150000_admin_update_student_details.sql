-- Edit Student: one atomic write for the student's live details.
-- Updates public.profiles (identity + contact) and, when the student has a registered
-- admission record, the same fields plus guardian, emergency contact and previous
-- education on that record (the profile page reads those from it).
-- Email, student number, program and enrollment are not changed here.
-- Requires Students "manage" permission (staff roles); RLS still applies (security invoker).

create or replace function public.admin_update_student_details(
  p_student_number text,
  p_details jsonb
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_record_id uuid;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  v_first text := nullif(btrim(d->>'first_name'), '');
  v_middle text := nullif(btrim(d->>'middle_name'), '');
  v_last text := nullif(btrim(d->>'last_name'), '');
  v_full text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.has_admin_permission('students', 'manage') then
    raise exception 'Students manage permission required' using errcode = '42501';
  end if;
  if v_first is null or v_last is null then
    raise exception 'First and last name are required' using errcode = '22023';
  end if;
  if d ? 'gender' and d->>'gender' is not null and d->>'gender' not in ('male', 'female') then
    raise exception 'Invalid gender' using errcode = '22023';
  end if;

  v_full := concat_ws(' ', v_first, v_middle, v_last);

  select sp.user_id into v_user_id
  from public.student_profiles sp
  where sp.student_number = upper(btrim(p_student_number));
  if v_user_id is null then
    return null;
  end if;

  update public.profiles set
    full_name = v_full,
    middle_name = v_middle,
    gender = nullif(d->>'gender', ''),
    date_of_birth = nullif(d->>'date_of_birth', '')::date,
    place_of_birth = nullif(btrim(d->>'place_of_birth'), ''),
    nationality = nullif(btrim(d->>'nationality'), ''),
    national_id = nullif(btrim(d->>'national_id'), ''),
    marital_status = nullif(d->>'marital_status', ''),
    phone = nullif(btrim(d->>'phone'), ''),
    whatsapp_phone = nullif(btrim(d->>'whatsapp_phone'), ''),
    country = coalesce(nullif(btrim(d->>'country'), ''), 'Somalia'),
    state_region = nullif(btrim(d->>'state_region'), ''),
    city = nullif(btrim(d->>'city'), ''),
    residential_address = nullif(btrim(d->>'residential_address'), '')
  where id = v_user_id;
  if not found then
    raise exception 'Student profile row was not updated' using errcode = 'P0002';
  end if;

  select ar.id into v_record_id
  from public.admission_records ar
  where ar.student_user_id = v_user_id and ar.status = 'registered'
  order by ar.registered_at desc nulls last
  limit 1;

  if v_record_id is not null then
    update public.admission_records set
      first_name = v_first,
      middle_name = v_middle,
      last_name = v_last,
      gender = nullif(d->>'gender', ''),
      date_of_birth = nullif(d->>'date_of_birth', '')::date,
      place_of_birth = nullif(btrim(d->>'place_of_birth'), ''),
      nationality = nullif(btrim(d->>'nationality'), ''),
      national_id = nullif(btrim(d->>'national_id'), ''),
      marital_status = nullif(d->>'marital_status', ''),
      phone = nullif(btrim(d->>'phone'), ''),
      whatsapp_phone = nullif(btrim(d->>'whatsapp_phone'), ''),
      country = coalesce(nullif(btrim(d->>'country'), ''), 'Somalia'),
      state_region = nullif(btrim(d->>'state_region'), ''),
      city = nullif(btrim(d->>'city'), ''),
      residential_address = nullif(btrim(d->>'residential_address'), ''),
      self_responsible = coalesce((d->>'self_responsible')::boolean, false),
      guardian_full_name = nullif(btrim(d->>'guardian_full_name'), ''),
      guardian_relationship = nullif(btrim(d->>'guardian_relationship'), ''),
      guardian_phone = nullif(btrim(d->>'guardian_phone'), ''),
      guardian_alt_phone = nullif(btrim(d->>'guardian_alt_phone'), ''),
      guardian_email = nullif(btrim(d->>'guardian_email'), ''),
      guardian_occupation = nullif(btrim(d->>'guardian_occupation'), ''),
      guardian_address = nullif(btrim(d->>'guardian_address'), ''),
      emergency_full_name = nullif(btrim(d->>'emergency_full_name'), ''),
      emergency_relationship = nullif(btrim(d->>'emergency_relationship'), ''),
      emergency_phone = nullif(btrim(d->>'emergency_phone'), ''),
      emergency_alt_phone = nullif(btrim(d->>'emergency_alt_phone'), ''),
      emergency_address = nullif(btrim(d->>'emergency_address'), ''),
      highest_education_level = nullif(btrim(d->>'highest_education_level'), ''),
      previous_school = nullif(btrim(d->>'previous_school'), ''),
      previous_school_country = nullif(btrim(d->>'previous_school_country'), ''),
      previous_school_city = nullif(btrim(d->>'previous_school_city'), ''),
      qualification_obtained = nullif(btrim(d->>'qualification_obtained'), ''),
      graduation_year = nullif(d->>'graduation_year', '')::integer,
      transfer_previous_institution = nullif(btrim(d->>'transfer_previous_institution'), ''),
      transfer_previous_program = nullif(btrim(d->>'transfer_previous_program'), ''),
      transfer_previous_student_id = nullif(btrim(d->>'transfer_previous_student_id'), ''),
      transfer_notes = nullif(btrim(d->>'transfer_notes'), '')
    where id = v_record_id;
  end if;

  return v_user_id::text;
end;
$$;

comment on function public.admin_update_student_details(text, jsonb) is
  'Edit Student: updates profile + registered admission record details atomically. Needs Students manage.';

revoke all on function public.admin_update_student_details(text, jsonb) from public, anon;
grant execute on function public.admin_update_student_details(text, jsonb) to authenticated;
