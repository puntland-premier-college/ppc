-- PPC Exams V1 Stage 1 — RLS + minimum authenticated GRANTs (forward-only).
-- Preserves existing exams / exam_results policies from Phase 4.
-- Students never SELECT exam_answer_keys.
-- Attempt/answer content writes are RPC-only (no authenticated INSERT/UPDATE grants
-- on exam_attempts / exam_answers except instructor grading columns via RPC DEFINER).

-- ===========================================================================
-- exam_questions
-- ===========================================================================
create policy exam_questions_select_enrolled_student
  on public.exam_questions
  for select
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_questions.exam_id
        and e.status in ('scheduled', 'open', 'closed', 'published')
        and public.student_enrolled_in_offering(e.course_offering_id)
    )
  );

create policy exam_questions_select_assigned_instructor
  on public.exam_questions
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_questions.exam_id
        and public.instructor_assigned_to_offering(e.course_offering_id)
    )
  );

create policy exam_questions_insert_assigned_instructor
  on public.exam_questions
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_questions.exam_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_questions_update_assigned_instructor
  on public.exam_questions
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_questions.exam_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_questions.exam_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_questions_delete_assigned_instructor
  on public.exam_questions
  for delete
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_questions.exam_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_questions_admin_select
  on public.exam_questions for select to authenticated
  using (public.is_admin());

create policy exam_questions_admin_insert
  on public.exam_questions for insert to authenticated
  with check (public.is_admin());

create policy exam_questions_admin_update
  on public.exam_questions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy exam_questions_admin_delete
  on public.exam_questions for delete to authenticated
  using (public.is_admin());

-- ===========================================================================
-- exam_options
-- ===========================================================================
create policy exam_options_select_enrolled_student
  on public.exam_options
  for select
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_options.question_id
        and e.status in ('scheduled', 'open', 'closed', 'published')
        and public.student_enrolled_in_offering(e.course_offering_id)
    )
  );

create policy exam_options_select_assigned_instructor
  on public.exam_options
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_options.question_id
        and public.instructor_assigned_to_offering(e.course_offering_id)
    )
  );

create policy exam_options_insert_assigned_instructor
  on public.exam_options
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_options.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_options_update_assigned_instructor
  on public.exam_options
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_options.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_options.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_options_delete_assigned_instructor
  on public.exam_options
  for delete
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_options.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_options_admin_select
  on public.exam_options for select to authenticated
  using (public.is_admin());

create policy exam_options_admin_insert
  on public.exam_options for insert to authenticated
  with check (public.is_admin());

create policy exam_options_admin_update
  on public.exam_options for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy exam_options_admin_delete
  on public.exam_options for delete to authenticated
  using (public.is_admin());

-- ===========================================================================
-- exam_answer_keys — NEVER student
-- ===========================================================================
create policy exam_answer_keys_select_assigned_instructor
  on public.exam_answer_keys
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_answer_keys.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_answer_keys_insert_assigned_instructor
  on public.exam_answer_keys
  for insert
  to authenticated
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_answer_keys.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_answer_keys_update_assigned_instructor
  on public.exam_answer_keys
  for update
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_answer_keys.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  )
  with check (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_answer_keys.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_answer_keys_delete_assigned_instructor
  on public.exam_answer_keys
  for delete
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_questions q
      join public.exams e on e.id = q.exam_id
      where q.id = exam_answer_keys.question_id
        and public.instructor_can_manage_offering(e.course_offering_id)
    )
  );

create policy exam_answer_keys_admin_select
  on public.exam_answer_keys for select to authenticated
  using (public.is_admin());

create policy exam_answer_keys_admin_insert
  on public.exam_answer_keys for insert to authenticated
  with check (public.is_admin());

create policy exam_answer_keys_admin_update
  on public.exam_answer_keys for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy exam_answer_keys_admin_delete
  on public.exam_answer_keys for delete to authenticated
  using (public.is_admin());

-- ===========================================================================
-- exam_attempts — student SELECT own; instructor SELECT manage/view; no direct writes
-- ===========================================================================
create policy exam_attempts_select_own_student
  on public.exam_attempts
  for select
  to authenticated
  using (
    public.is_student()
    and student_id = auth.uid()
  );

create policy exam_attempts_select_assigned_instructor
  on public.exam_attempts
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exams e
      where e.id = exam_attempts.exam_id
        and public.instructor_can_view_offering(e.course_offering_id)
    )
  );

create policy exam_attempts_admin_select
  on public.exam_attempts for select to authenticated
  using (public.is_admin());

-- No authenticated INSERT/UPDATE/DELETE policies — RPCs are SECURITY DEFINER.

-- ===========================================================================
-- exam_answers — student SELECT own attempt answers; instructor SELECT; no direct writes
-- ===========================================================================
create policy exam_answers_select_own_student
  on public.exam_answers
  for select
  to authenticated
  using (
    public.is_student()
    and exists (
      select 1
      from public.exam_attempts a
      where a.id = exam_answers.attempt_id
        and a.student_id = auth.uid()
    )
  );

create policy exam_answers_select_assigned_instructor
  on public.exam_answers
  for select
  to authenticated
  using (
    public.is_instructor()
    and exists (
      select 1
      from public.exam_attempts a
      join public.exams e on e.id = a.exam_id
      where a.id = exam_answers.attempt_id
        and public.instructor_can_view_offering(e.course_offering_id)
    )
  );

create policy exam_answers_admin_select
  on public.exam_answers for select to authenticated
  using (public.is_admin());

-- ===========================================================================
-- GRANTs (minimum)
-- ===========================================================================
grant select on table public.exam_questions to authenticated;
grant select on table public.exam_options to authenticated;
grant select on table public.exam_attempts to authenticated;
grant select on table public.exam_answers to authenticated;

-- Answer keys: instructor/admin only via RLS; still need SELECT/INSERT/UPDATE/DELETE grants
grant select, insert, update, delete on table public.exam_answer_keys to authenticated;

grant insert (
  exam_id,
  question_type,
  prompt,
  points,
  sort_order
) on table public.exam_questions to authenticated;

grant update (
  question_type,
  prompt,
  points,
  sort_order
) on table public.exam_questions to authenticated;

grant delete on table public.exam_questions to authenticated;

grant insert (
  question_id,
  label,
  sort_order
) on table public.exam_options to authenticated;

grant update (
  label,
  sort_order
) on table public.exam_options to authenticated;

grant delete on table public.exam_options to authenticated;

grant insert (
  question_id,
  correct_option_id,
  expected_answer
) on table public.exam_answer_keys to authenticated;

grant update (
  correct_option_id,
  expected_answer
) on table public.exam_answer_keys to authenticated;

-- Explicit: no INSERT/UPDATE/DELETE grants on exam_attempts or exam_answers for authenticated.
-- All student/instructor mutations go through DEFINER RPCs.
