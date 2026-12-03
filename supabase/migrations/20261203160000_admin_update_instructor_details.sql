-- Edit Instructor: one atomic write for an instructor's details.
-- Updates public.profiles (identity + contact), public.instructor_profiles (employment,
-- qualification summary, specialization, bio) and, when present, the registered
-- instructor admission record (all details incl. emergency contact, qualifications,
-- experience). Email, instructor number, account status and documents are not changed here.
-- SECURITY DEFINER because instructor_profiles employment columns are not granted to
-- authenticated; access is limited to staff with Instructors "manage" permission.

create or replace function public.admin_update_instructor_details(
  p_instructor_number text,
  p_details jsonb
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_record_id uuid;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  v_first text := nullif(btrim(d->>'first_name'), '');
  v_middle text := nullif(btrim(d->>'middle_name'), '');
  v_last text := nullif(btrim(d->>'last_name'), '');
  v_faculty uuid := nullif(d->>'faculty_id', '')::uuid;
  v_department uuid := nullif(d->>'department_id', '')::uuid;
  v_start date := nullif(d->>'employment_start_date', '')::date;
  v_end date := nullif(d->>'contract_end_date', '')::date;
  v_languages text[];
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not public.has_admin_permission('instructors', 'manage') then
    raise exception 'Instructors manage permission required' using errcode = '42501';
  end if;
  if v_first is null or v_last is null then
    raise exception 'First and last name are required' using errcode = '22023';
  end if;
  if d->>'gender' is not null and d->>'gender' <> '' and d->>'gender' not in ('male', 'female') then
    raise exception 'Invalid gender' using errcode = '22023';
  end if;
  if v_department is not null and not exists (
    select 1 from public.departments dp where dp.id = v_department and dp.faculty_id = v_faculty
  ) then
    raise exception 'Department does not belong to the selected faculty' using errcode = '22023';
  end if;
  if v_start is not null and v_end is not null and v_end < v_start then
    raise exception 'Contract end date must be on or after the start date' using errcode = '22023';
  end if;

  select array_agg(x) into v_languages
  from jsonb_array_elements_text(coalesce(d->'teaching_languages', '[]'::jsonb)) as x;

  select ip.user_id into v_user_id
  from public.instructor_profiles ip
  where ip.instructor_number = upper(btrim(p_instructor_number));
  if v_user_id is null then
    return null;
  end if;

  update public.profiles set
    full_name = concat_ws(' ', v_first, v_middle, v_last),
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

  update public.instructor_profiles set
    academic_title = nullif(d->>'academic_title', ''),
    employment_type = nullif(d->>'employment_type', ''),
    faculty_id = v_faculty,
    department_id = v_department,
    employment_start_date = v_start,
    contract_end_date = v_end,
    highest_degree = nullif(d->>'highest_degree', ''),
    specialization = nullif(btrim(d->>'specialization'), ''),
    bio = nullif(btrim(d->>'bio'), '')
  where user_id = v_user_id;

  select r.id into v_record_id
  from public.instructor_admission_records r
  where r.instructor_user_id = v_user_id and r.status = 'registered'
  order by r.registered_at desc nulls last
  limit 1;

  if v_record_id is not null then
    update public.instructor_admission_records set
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
      emergency_full_name = nullif(btrim(d->>'emergency_full_name'), ''),
      emergency_relationship = nullif(btrim(d->>'emergency_relationship'), ''),
      emergency_phone = nullif(btrim(d->>'emergency_phone'), ''),
      emergency_alt_phone = nullif(btrim(d->>'emergency_alt_phone'), ''),
      emergency_address = nullif(btrim(d->>'emergency_address'), ''),
      highest_degree = nullif(d->>'highest_degree', ''),
      field_of_study = nullif(btrim(d->>'field_of_study'), ''),
      degree_institution = nullif(btrim(d->>'degree_institution'), ''),
      degree_country = nullif(btrim(d->>'degree_country'), ''),
      degree_year = nullif(d->>'degree_year', '')::integer,
      other_certifications = nullif(btrim(d->>'other_certifications'), ''),
      teaching_languages = coalesce(v_languages, '{}'),
      years_experience = nullif(d->>'years_experience', '')::integer,
      previous_employer = nullif(btrim(d->>'previous_employer'), ''),
      previous_position = nullif(btrim(d->>'previous_position'), ''),
      specialization = nullif(btrim(d->>'specialization'), ''),
      bio = nullif(btrim(d->>'bio'), ''),
      faculty_id = v_faculty,
      department_id = v_department,
      academic_title = nullif(d->>'academic_title', ''),
      employment_type = nullif(d->>'employment_type', ''),
      employment_start_date = v_start,
      contract_end_date = v_end
    where id = v_record_id;
  end if;

  return v_user_id::text;
end;
$$;

comment on function public.admin_update_instructor_details(text, jsonb) is
  'Edit Instructor: updates profile, instructor profile and registered admission record atomically. Needs Instructors manage.';

revoke all on function public.admin_update_instructor_details(text, jsonb) from public, anon;
grant execute on function public.admin_update_instructor_details(text, jsonb) to authenticated;
