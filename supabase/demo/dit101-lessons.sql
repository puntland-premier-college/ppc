-- LOCAL DEMO ONLY. Do not run against the cloud project.
-- Adds two modules and five published written lessons to DIT101 so the student
-- course pages can be checked with real content. Safe to re-run: skips when
-- DIT101 already has modules.

do $$
declare
  v_course uuid;
  v_m1 uuid;
  v_m2 uuid;
  v_lesson uuid;
  v_item record;
begin
  select id into v_course from public.courses where code = 'DIT101';
  if v_course is null then
    raise notice 'DIT101 not found; nothing to do.';
    return;
  end if;
  if exists (select 1 from public.course_modules where course_id = v_course) then
    raise notice 'DIT101 already has modules; skipped.';
    return;
  end if;

  insert into public.course_modules (course_id, title, description, sort_order)
  values (v_course, 'Getting started with computers', 'What a computer is and how its parts work together.', 1)
  returning id into v_m1;
  insert into public.course_modules (course_id, title, description, sort_order)
  values (v_course, 'Software and the internet', 'Operating systems, applications and how the internet connects them.', 2)
  returning id into v_m2;

  for v_item in
    select * from (values
      (v_m1, 1, 'What is information technology?', 'Information technology (IT) is the use of computers, networks and software to store, process and share information.'),
      (v_m1, 2, 'Inside the computer: hardware', 'The CPU processes instructions, memory (RAM) holds work in progress, and storage keeps files when the power is off.'),
      (v_m1, 3, 'Input and output devices', 'Keyboards, mice and microphones send information in; screens, printers and speakers send it out.'),
      (v_m2, 1, 'Operating systems', 'An operating system such as Windows, macOS or Linux manages the hardware and runs your applications.'),
      (v_m2, 2, 'How the internet works', 'Computers connect through networks. The internet is a network of networks that exchange data using shared rules (protocols).')
    ) as t(module_id, sort_order, title, body)
  loop
    insert into public.lessons (module_id, title, lesson_type, description, sort_order, is_published)
    values (v_item.module_id, v_item.title, 'written', null, v_item.sort_order, true)
    returning id into v_lesson;
    insert into public.lesson_materials (lesson_id, title, material_type, content, sort_order, is_required)
    values (v_lesson, 'Reading', 'text', v_item.body, 1, true);
  end loop;
end $$;
