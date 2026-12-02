-- PPC demo courses + exam — LOCAL DEVELOPMENT ONLY.
-- Requires supabase/demo/academic-demo.sql (DIT program, 2026–2027 Semester 1),
-- a registered instructor INS-2026-001 and a student PPC-2026-013 enrolled in DIT.
--
-- Creates two DIT courses offered in Semester 1 and taught by INS-2026-001,
-- enrolls the student in them, and adds one draft exam to build questions on.
-- Re-runnable: rows that already exist are skipped.
--   docker cp supabase/demo/exam-demo.sql supabase_db_ppc:/tmp/exam-demo.sql
--   docker exec supabase_db_ppc psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/exam-demo.sql
-- Never run this against the cloud project.

begin;

insert into public.courses (code, title, description, short_description, credits, status, level, course_type, language)
values
  ('DIT101', 'Introduction to Information Technology',
   'Computer hardware, software, operating systems, networks and the internet.',
   'Foundations of computing and IT.', 3, 'active', 'year_1', 'core', 'English'),
  ('DIT102', 'Web Fundamentals',
   'HTML, CSS and the basics of how the web works.',
   'Build and style simple web pages.', 3, 'active', 'year_1', 'core', 'English')
on conflict (code) do nothing;

insert into public.program_courses (program_id, course_id, is_required, sort_order)
select p.id, c.id, true, row_number() over (order by c.code) - 1
from public.programs p
join public.courses c on c.code in ('DIT101', 'DIT102')
where p.code = 'DIT'
on conflict (program_id, course_id) do nothing;

insert into public.course_offerings (course_id, semester_id, instructor_id, program_id, status)
select c.id, s.id, ip.user_id, p.id, 'active'
from public.courses c
join public.programs p on p.code = 'DIT'
join public.academic_years y on y.name = '2026–2027'
join public.semesters s on s.academic_year_id = y.id and s.semester_number = 1
join public.instructor_profiles ip on ip.instructor_number = 'INS-2026-001'
where c.code in ('DIT101', 'DIT102')
on conflict (course_id, semester_id, instructor_id) do nothing;

-- Enroll the demo student's active DIT program enrollment in both offerings.
insert into public.course_enrollments (enrollment_id, course_offering_id, status)
select e.id, o.id, 'enrolled'
from public.student_profiles sp
join public.enrollments e on e.student_id = sp.user_id and e.status = 'active'
join public.course_offerings o on o.semester_id = e.semester_id and o.program_id = e.program_id
join public.courses c on c.id = o.course_id and c.code in ('DIT101', 'DIT102')
where sp.student_number = 'PPC-2026-013'
on conflict (enrollment_id, course_offering_id) do nothing;

-- One draft exam to build questions on (no questions yet).
insert into public.exams (course_offering_id, title, exam_type, exam_date, start_time, duration_minutes, max_score, instructions, status)
select o.id, 'Midterm — Introduction to IT', 'midterm', current_date + 7, '09:00', 60, 20,
       'Answer all questions. Multiple choice and True/False are marked automatically.', 'draft'
from public.course_offerings o
join public.courses c on c.id = o.course_id and c.code = 'DIT101'
where not exists (
  select 1 from public.exams x where x.course_offering_id = o.id and x.title = 'Midterm — Introduction to IT'
)
limit 1;

commit;

select c.code, s.name as semester, ip.instructor_number,
       (select count(*) from public.course_enrollments ce where ce.course_offering_id = o.id) as students,
       (select count(*) from public.exams x where x.course_offering_id = o.id) as exams
from public.course_offerings o
join public.courses c on c.id = o.course_id
join public.semesters s on s.id = o.semester_id
join public.instructor_profiles ip on ip.user_id = o.instructor_id
order by c.code;
