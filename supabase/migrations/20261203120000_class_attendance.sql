-- Student attendance for every class session (in person or online).
--
-- * class_sessions: one row per class meeting of a course offering.
-- * session_attendance: one row per student per session (present/late/absent/excused).
-- * Live classes keep their own attendance_records and are counted as sessions too.
--
-- Counting rule (agreed with the college):
--   attended = present + late; counted = present + late + absent; excused is left out;
--   a held session with no mark for a student is "unmarked" and not counted.
--   percent = attended / counted. Below 75% shows a warning (nothing is blocked).
-- A session is "held" when it is not cancelled and its date is today or earlier (EAT).
--
-- Writes only through RPCs: the offering's instructor, or an admin whose role can
-- change Courses. Reads: admins, the offering's instructor, and each student (own rows).

create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  course_offering_id uuid not null references public.course_offerings (id) on delete cascade,
  session_date date not null,
  start_time time,
  end_time time,
  topic text,
  mode text not null default 'in_person',
  location text,
  status text not null default 'scheduled',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint class_sessions_mode_check check (mode in ('in_person', 'online')),
  constraint class_sessions_status_check check (status in ('scheduled', 'cancelled')),
  constraint class_sessions_time_check check (end_time is null or start_time is null or end_time > start_time),
  constraint class_sessions_topic_len check (topic is null or char_length(topic) <= 200),
  constraint class_sessions_location_len check (location is null or char_length(location) <= 200)
);
create index if not exists class_sessions_offering_date_idx on public.class_sessions (course_offering_id, session_date);

create table if not exists public.session_attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  student_id uuid not null references public.student_profiles (user_id) on delete cascade,
  status text not null,
  note text,
  marked_by uuid references public.profiles (id) on delete set null,
  marked_at timestamptz not null default now(),
  constraint session_attendance_status_check check (status in ('present', 'late', 'absent', 'excused')),
  constraint session_attendance_note_len check (note is null or char_length(note) <= 300),
  constraint session_attendance_unique unique (session_id, student_id)
);
create index if not exists session_attendance_student_idx on public.session_attendance (student_id);

alter table public.class_sessions enable row level security;
alter table public.session_attendance enable row level security;

drop policy if exists class_sessions_select on public.class_sessions;
create policy class_sessions_select on public.class_sessions for select to authenticated using (
  public.is_admin()
  or public.instructor_can_view_offering(course_offering_id)
  or public.student_enrolled_in_offering(course_offering_id)
);

drop policy if exists session_attendance_select on public.session_attendance;
create policy session_attendance_select on public.session_attendance for select to authenticated using (
  student_id = auth.uid()
  or public.is_admin()
  or exists (
    select 1 from public.class_sessions cs
     where cs.id = session_attendance.session_id
       and public.instructor_can_view_offering(cs.course_offering_id)
  )
);

revoke all on public.class_sessions from anon, authenticated;
revoke all on public.session_attendance from anon, authenticated;
grant select on public.class_sessions to authenticated;
grant select on public.session_attendance to authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function app_private.eat_today()
returns date
language sql
stable
as $$
  select (now() at time zone 'Africa/Mogadishu')::date;
$$;

create or replace function app_private.can_take_attendance(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.instructor_can_manage_offering(p_offering_id)
      or public.has_admin_permission('courses', 'manage');
$$;

create or replace function app_private.can_view_attendance(p_offering_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.instructor_can_view_offering(p_offering_id)
      or public.has_admin_permission('students', 'view')
      or public.has_admin_permission('courses', 'view');
$$;

-- Students on an offering's register (enrolled or completed course enrollment).
create or replace function app_private.offering_students(p_offering_id uuid)
returns table (student_id uuid, full_name text, student_number text)
language sql
stable
security definer
set search_path = public
as $$
  select distinct e.student_id, coalesce(p.full_name, sp.student_number, 'Student'), sp.student_number
    from public.course_enrollments ce
    join public.enrollments e on e.id = ce.enrollment_id
    join public.student_profiles sp on sp.user_id = e.student_id
    left join public.profiles p on p.id = e.student_id
   where ce.course_offering_id = p_offering_id
     and ce.status in ('enrolled', 'completed');
$$;

-- Per-student counts for one offering: class sessions + live classes that were held.
create or replace function app_private.attendance_counts(p_offering_id uuid)
returns table (
  student_id uuid, full_name text, student_number text,
  held integer, present integer, late integer, absent integer, excused integer, unmarked integer,
  percent numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with held as (
    select 'class'::text as kind, cs.id as sid
      from public.class_sessions cs
     where cs.course_offering_id = p_offering_id
       and cs.status <> 'cancelled'
       and cs.session_date <= app_private.eat_today()
    union all
    select 'live', lc.id
      from public.live_classes lc
     where lc.course_offering_id = p_offering_id
       and lc.status <> 'cancelled'
       and lc.scheduled_date <= app_private.eat_today()
  ),
  marks as (
    select 'class'::text as kind, sa.session_id as sid, sa.student_id, sa.status from public.session_attendance sa
    union all
    select 'live', ar.live_class_id, ar.student_id, ar.status from public.attendance_records ar
  ),
  grid as (
    select st.student_id, st.full_name, st.student_number, h.kind, h.sid, m.status
      from app_private.offering_students(p_offering_id) st
      cross join held h
      left join marks m on m.kind = h.kind and m.sid = h.sid and m.student_id = st.student_id
  ),
  agg as (
    select st.student_id, st.full_name, st.student_number,
           count(g.sid)::integer as held,
           count(*) filter (where g.status = 'present')::integer as present,
           count(*) filter (where g.status = 'late')::integer as late,
           count(*) filter (where g.status = 'absent')::integer as absent,
           count(*) filter (where g.status = 'excused')::integer as excused,
           count(*) filter (where g.sid is not null and g.status is null)::integer as unmarked
      from app_private.offering_students(p_offering_id) st
      left join grid g on g.student_id = st.student_id
     group by st.student_id, st.full_name, st.student_number
  )
  select a.*,
         case when (a.present + a.late + a.absent) > 0
              then round(100.0 * (a.present + a.late) / (a.present + a.late + a.absent), 1)
         end as percent
    from agg a;
$$;

-- ---------------------------------------------------------------------------
-- Instructor / admin RPCs
-- ---------------------------------------------------------------------------
create or replace function public.save_class_session(
  p_session_id uuid,
  p_offering_id uuid,
  p_session_date date,
  p_start_time time,
  p_end_time time,
  p_topic text,
  p_mode text,
  p_location text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offering uuid := p_offering_id;
  v_id uuid;
begin
  if p_session_id is not null then
    select course_offering_id into v_offering from public.class_sessions where id = p_session_id;
    if not found then
      raise exception 'Session not found.';
    end if;
  end if;
  if v_offering is null or not app_private.can_take_attendance(v_offering) then
    raise exception 'You can only manage sessions for courses you teach.' using errcode = '42501';
  end if;
  if p_session_date is null then
    raise exception 'Choose the date of the class.';
  end if;
  if p_session_date > app_private.eat_today() + 366 or p_session_date < app_private.eat_today() - 366 then
    raise exception 'The date must be within a year of today.';
  end if;
  if p_mode not in ('in_person', 'online') then
    raise exception 'Choose in person or online.';
  end if;
  if p_end_time is not null and p_start_time is not null and p_end_time <= p_start_time then
    raise exception 'The class must end after it starts.';
  end if;

  if p_session_id is null then
    insert into public.class_sessions (course_offering_id, session_date, start_time, end_time, topic, mode, location, created_by)
    values (v_offering, p_session_date, p_start_time, p_end_time, nullif(btrim(p_topic), ''), p_mode, nullif(btrim(p_location), ''), auth.uid())
    returning id into v_id;
    return v_id;
  end if;

  update public.class_sessions
     set session_date = p_session_date, start_time = p_start_time, end_time = p_end_time,
         topic = nullif(btrim(p_topic), ''), mode = p_mode, location = nullif(btrim(p_location), ''),
         updated_at = now()
   where id = p_session_id;
  return p_session_id;
end;
$$;

create or replace function public.set_class_session_cancelled(p_session_id uuid, p_cancelled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offering uuid;
begin
  select course_offering_id into v_offering from public.class_sessions where id = p_session_id;
  if not found then
    raise exception 'Session not found.';
  end if;
  if not app_private.can_take_attendance(v_offering) then
    raise exception 'You can only manage sessions for courses you teach.' using errcode = '42501';
  end if;
  update public.class_sessions
     set status = case when p_cancelled then 'cancelled' else 'scheduled' end, updated_at = now()
   where id = p_session_id;
end;
$$;

create or replace function public.delete_class_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offering uuid;
begin
  select course_offering_id into v_offering from public.class_sessions where id = p_session_id;
  if not found then
    raise exception 'Session not found.';
  end if;
  if not app_private.can_take_attendance(v_offering) then
    raise exception 'You can only manage sessions for courses you teach.' using errcode = '42501';
  end if;
  if exists (select 1 from public.session_attendance where session_id = p_session_id) then
    raise exception 'This session already has attendance. Cancel it instead of deleting it.';
  end if;
  delete from public.class_sessions where id = p_session_id;
end;
$$;

-- p_records: [{"studentId": uuid, "status": "present|late|absent|excused", "note": "..."}]
create or replace function public.save_session_attendance(p_session_id uuid, p_records jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session record;
  r jsonb;
  v_student uuid;
  v_status text;
  v_note text;
  v_count integer := 0;
begin
  select * into v_session from public.class_sessions where id = p_session_id;
  if not found then
    raise exception 'Session not found.';
  end if;
  if not app_private.can_take_attendance(v_session.course_offering_id) then
    raise exception 'You can only take attendance for courses you teach.' using errcode = '42501';
  end if;
  if v_session.status = 'cancelled' then
    raise exception 'This session was cancelled. Restore it before taking attendance.';
  end if;
  if v_session.session_date > app_private.eat_today() then
    raise exception 'You can take attendance on the day of the class or later.';
  end if;
  if p_records is null or jsonb_typeof(p_records) <> 'array' then
    raise exception 'Attendance list is missing.';
  end if;

  for r in select * from jsonb_array_elements(p_records) loop
    v_student := nullif(r ->> 'studentId', '')::uuid;
    v_status := r ->> 'status';
    v_note := nullif(btrim(coalesce(r ->> 'note', '')), '');
    if v_status not in ('present', 'late', 'absent', 'excused') then
      raise exception 'Invalid attendance status.';
    end if;
    if v_note is not null and char_length(v_note) > 300 then
      raise exception 'Notes must be 300 characters or fewer.';
    end if;
    if not exists (select 1 from app_private.offering_students(v_session.course_offering_id) s where s.student_id = v_student) then
      raise exception 'A student on the list is not registered for this course.';
    end if;
    insert into public.session_attendance (session_id, student_id, status, note, marked_by, marked_at)
    values (p_session_id, v_student, v_status, v_note, auth.uid(), now())
    on conflict (session_id, student_id) do update
      set status = excluded.status, note = excluded.note, marked_by = auth.uid(), marked_at = now();
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.offering_roster(p_offering_id uuid)
returns table (student_id uuid, full_name text, student_number text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not app_private.can_view_attendance(p_offering_id) then
    raise exception 'You do not have access to this course.' using errcode = '42501';
  end if;
  return query select * from app_private.offering_students(p_offering_id) order by 2;
end;
$$;

create or replace function public.offering_attendance_summary(p_offering_id uuid)
returns table (
  student_id uuid, full_name text, student_number text,
  held integer, present integer, late integer, absent integer, excused integer, unmarked integer,
  percent numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not app_private.can_view_attendance(p_offering_id) then
    raise exception 'You do not have access to this course.' using errcode = '42501';
  end if;
  return query select * from app_private.attendance_counts(p_offering_id) order by 2;
end;
$$;

-- ---------------------------------------------------------------------------
-- Student RPCs (own data only)
-- ---------------------------------------------------------------------------
create or replace function public.my_attendance()
returns table (
  offering_id uuid, course_code text, course_title text,
  held integer, present integer, late integer, absent integer, excused integer, unmarked integer,
  percent numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select o.id, c.code, c.title, a.held, a.present, a.late, a.absent, a.excused, a.unmarked, a.percent
    from public.course_offerings o
    join public.courses c on c.id = o.course_id
    cross join lateral app_private.attendance_counts(o.id) a
   where public.student_enrolled_in_offering(o.id)
     and a.student_id = auth.uid()
   order by c.code;
$$;

create or replace function public.my_attendance_sessions(p_offering_id uuid)
returns table (
  kind text, session_id uuid, session_date date, start_time time, topic text, mode text,
  cancelled boolean, status text, note text
)
language sql
stable
security definer
set search_path = public
as $$
  select 'class', cs.id, cs.session_date, cs.start_time, cs.topic, cs.mode, cs.status = 'cancelled', sa.status, sa.note
    from public.class_sessions cs
    left join public.session_attendance sa on sa.session_id = cs.id and sa.student_id = auth.uid()
   where cs.course_offering_id = p_offering_id
     and cs.session_date <= app_private.eat_today()
     and public.student_enrolled_in_offering(p_offering_id)
  union all
  select 'live', lc.id, lc.scheduled_date, lc.start_time, lc.title, 'online', lc.status = 'cancelled', ar.status, null
    from public.live_classes lc
    left join public.attendance_records ar on ar.live_class_id = lc.id and ar.student_id = auth.uid()
   where lc.course_offering_id = p_offering_id
     and lc.scheduled_date <= app_private.eat_today()
     and public.student_enrolled_in_offering(p_offering_id)
  order by 3 desc, 4 desc nulls last;
$$;

-- ---------------------------------------------------------------------------
-- Admin overview
-- ---------------------------------------------------------------------------
create or replace function public.admin_attendance_overview()
returns table (
  offering_id uuid, course_code text, course_title text, instructor_name text,
  students integer, sessions_held integer, average_percent numeric, below_threshold integer, unmarked integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.has_admin_permission('students', 'view') or public.has_admin_permission('courses', 'view')) then
    raise exception 'You do not have access to attendance.' using errcode = '42501';
  end if;
  return query
  select o.id, c.code, c.title, p.full_name,
         count(a.student_id)::integer,
         coalesce(max(a.held), 0)::integer,
         round(avg(a.percent), 1),
         count(*) filter (where a.percent is not null and a.percent < 75)::integer,
         coalesce(sum(a.unmarked), 0)::integer
    from public.course_offerings o
    join public.courses c on c.id = o.course_id
    left join public.profiles p on p.id = o.instructor_id
    left join lateral app_private.attendance_counts(o.id) a on true
   where o.status in ('planned', 'active', 'completed')
   group by o.id, c.code, c.title, p.full_name
   order by c.code;
end;
$$;

revoke all on function app_private.eat_today() from public, anon;
revoke all on function app_private.can_take_attendance(uuid) from public, anon;
revoke all on function app_private.can_view_attendance(uuid) from public, anon;
revoke all on function app_private.offering_students(uuid) from public, anon;
revoke all on function app_private.attendance_counts(uuid) from public, anon;
grant execute on function app_private.eat_today() to authenticated;

do $grants$
declare
  f text;
begin
  foreach f in array array[
    'public.save_class_session(uuid, uuid, date, time, time, text, text, text)',
    'public.set_class_session_cancelled(uuid, boolean)',
    'public.delete_class_session(uuid)',
    'public.save_session_attendance(uuid, jsonb)',
    'public.offering_roster(uuid)',
    'public.offering_attendance_summary(uuid)',
    'public.my_attendance()',
    'public.my_attendance_sessions(uuid)',
    'public.admin_attendance_overview()'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$grants$;
