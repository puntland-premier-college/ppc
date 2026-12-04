-- Public academic catalog for the college website (separate project).
-- Returns only active faculties, departments, programs and courses, with the
-- program each course is offered in, as one JSON document. Public catalog data
-- only: no people, offerings detail, fees or anything else. Callable with the anon key.

create or replace function public.public_academic_catalog()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'faculties', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'code', f.code, 'name', f.name, 'description', f.description) order by f.name)
      from public.faculties f
      where f.status = 'active'
    ), '[]'::jsonb),
    'departments', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'code', d.code, 'name', d.name, 'description', d.description, 'faculty_id', d.faculty_id) order by d.name)
      from public.departments d
      join public.faculties f on f.id = d.faculty_id and f.status = 'active'
      where d.status = 'active'
    ), '[]'::jsonb),
    'programs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'code', p.code, 'name', p.name, 'program_type', p.program_type,
        'duration', p.duration, 'description', p.description, 'department_id', p.department_id
      ) order by p.name)
      from public.programs p
      join public.departments d on d.id = p.department_id and d.status = 'active'
      join public.faculties f on f.id = d.faculty_id and f.status = 'active'
      where p.status = 'active'
    ), '[]'::jsonb),
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'code', c.code, 'title', c.title,
        'description', coalesce(nullif(c.short_description, ''), c.description),
        'credits', c.credits, 'level', c.level,
        'program_ids', coalesce((
          select jsonb_agg(distinct o.program_id)
          from public.course_offerings o
          join public.programs p on p.id = o.program_id and p.status = 'active'
          where o.course_id = c.id and o.status <> 'cancelled'
        ), '[]'::jsonb)
      ) order by c.code)
      from public.courses c
      where c.status = 'active'
    ), '[]'::jsonb)
  )
$$;

comment on function public.public_academic_catalog() is
  'Active faculties, departments, programs and courses for the public college website (anon).';

revoke all on function public.public_academic_catalog() from public;
grant execute on function public.public_academic_catalog() to anon, authenticated;
