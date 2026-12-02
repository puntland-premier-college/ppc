-- PPC demo academic structure — LOCAL DEVELOPMENT ONLY.
-- Two contrasting faculties, each with departments and programs, plus one
-- global academic year with two semesters, so Academic Management pages and
-- the student registration wizard have something real to select.
--
-- Re-runnable: every insert skips rows whose unique code/name already exists.
-- Load into the local Docker database:
--   Get-Content supabase/demo/academic-demo.sql | docker exec -i supabase_db_ppc psql -U postgres -v ON_ERROR_STOP=1
-- Never run this against the cloud project.

begin;

-- Faculties ---------------------------------------------------------------
insert into public.faculties (code, name, description, status) values
  ('FCIT', 'Faculty of Computing & Information Technology',
   'Software, networks and information systems. Demo data.', 'active'),
  ('FBM', 'Faculty of Business & Management',
   'Accounting, finance and business administration. Demo data.', 'active')
on conflict (code) do nothing;

-- Departments -------------------------------------------------------------
insert into public.departments (faculty_id, code, name, description, status)
select f.id, d.code, d.name, d.description, 'active'
from (values
  ('FCIT', 'CS',  'Computer Science',          'Programming, algorithms and software engineering.'),
  ('FCIT', 'IS',  'Information Systems',       'Databases, networks and business systems.'),
  ('FBM',  'ACC', 'Accounting & Finance',      'Financial accounting, auditing and banking.'),
  ('FBM',  'BA',  'Business Administration',   'Management, marketing and entrepreneurship.')
) as d(faculty_code, code, name, description)
join public.faculties f on f.code = d.faculty_code
on conflict (code) do nothing;

-- Programs ------------------------------------------------------------------
-- Each faculty gets a bachelor and a diploma, so both study levels in the
-- registration wizard have options.
insert into public.programs (department_id, code, name, program_type, duration, description, status)
select d.id, p.code, p.name, p.program_type, p.duration, p.description, 'active'
from (values
  ('CS',  'BSCS', 'Bachelor of Science in Computer Science',      'bachelor', '4 years',
   'Core computing degree covering programming, data structures and software engineering.'),
  ('CS',  'DIT',  'Diploma in Information Technology',            'diploma',  '2 years',
   'Practical IT skills: office systems, web basics and technical support.'),
  ('IS',  'BSIS', 'Bachelor of Science in Information Systems',   'bachelor', '4 years',
   'Databases, networking and systems analysis for organisations.'),
  ('ACC', 'BAF',  'Bachelor of Accounting & Finance',             'bachelor', '4 years',
   'Financial reporting, auditing, taxation and corporate finance.'),
  ('ACC', 'DACC', 'Diploma in Accounting',                        'diploma',  '2 years',
   'Bookkeeping, payroll and accounting software for small businesses.'),
  ('BA',  'BBA',  'Bachelor of Business Administration',          'bachelor', '4 years',
   'Management, marketing, human resources and entrepreneurship.')
) as p(department_code, code, name, program_type, duration, description)
join public.departments d on d.code = p.department_code
on conflict (code) do nothing;

-- Academic year + semesters (global, shared by every faculty) --------------
insert into public.academic_years (name, status, start_date, end_date) values
  ('2026–2027', 'active', '2026-09-01', '2027-07-31')
on conflict (name) do nothing;

insert into public.semesters (academic_year_id, name, semester_number, status, start_date, end_date)
select y.id, s.name, s.semester_number, 'active', s.start_date::date, s.end_date::date
from (values
  ('Semester 1', 1, '2026-09-01', '2027-01-31'),
  ('Semester 2', 2, '2027-02-15', '2027-07-31')
) as s(name, semester_number, start_date, end_date)
join public.academic_years y on y.name = '2026–2027'
on conflict (academic_year_id, semester_number) do nothing;

commit;

-- Summary
select f.code as faculty, d.code as department, p.code as program, p.program_type
from public.faculties f
join public.departments d on d.faculty_id = f.id
left join public.programs p on p.department_id = d.id
where f.code in ('FCIT', 'FBM')
order by f.code, d.code, p.code;
