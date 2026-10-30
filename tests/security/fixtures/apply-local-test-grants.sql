-- PPC LOCAL-ONLY test grants for Auth + RLS L1/L2 harness.
-- NOT a production migration. Do NOT copy into supabase/migrations/.
-- Apply only via: pnpm test:security:grants:local
--   (requires PPC_ALLOW_TEST_GRANTS=local-only and local Supabase guards).
--
-- Scope:
--   - Role: authenticated only
--   - No grants to anon
--   - No DELETE
--   - No finance tables (fee_structures, invoices, payments,
--     payment_transactions, receipts)
--   - No policy / schema / function / trigger changes

-- ---------------------------------------------------------------------------
-- SELECT: non-finance application tables (includes Exams V1 CBT tables)
-- ---------------------------------------------------------------------------
grant select on table public.profiles to authenticated;
grant select on table public.student_profiles to authenticated;
grant select on table public.instructor_profiles to authenticated;
grant select on table public.user_roles to authenticated;
grant select on table public.programs to authenticated;
grant select on table public.academic_years to authenticated;
grant select on table public.semesters to authenticated;
grant select on table public.courses to authenticated;
grant select on table public.course_offerings to authenticated;
grant select on table public.enrollments to authenticated;
grant select on table public.course_enrollments to authenticated;
grant select on table public.course_modules to authenticated;
grant select on table public.lessons to authenticated;
grant select on table public.lesson_materials to authenticated;
grant select on table public.assignments to authenticated;
grant select on table public.submissions to authenticated;
grant select on table public.assignment_attachments to authenticated;
grant select on table public.submission_files to authenticated;
grant select on table public.exams to authenticated;
grant select on table public.exam_results to authenticated;
-- Exams V1 CBT tables (SELECT only — attempts/answers mutate via DEFINER RPCs)
grant select on table public.exam_questions to authenticated;
grant select on table public.exam_options to authenticated;
grant select on table public.exam_attempts to authenticated;
grant select on table public.exam_answers to authenticated;
-- exam_answer_keys: SELECT granted so instructor/admin RLS policies work;
-- students have no SELECT policy (confidentiality via RLS, not privilege revoke)
grant select on table public.exam_answer_keys to authenticated;
grant select on table public.live_classes to authenticated;
grant select on table public.attendance_records to authenticated;
grant select on table public.lesson_progress to authenticated;
grant select on table public.certificates to authenticated;
grant select on table public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- INSERT / UPDATE: tables with write policies exercised by L1/L2 tests
-- ---------------------------------------------------------------------------
grant update on table public.profiles to authenticated;

grant insert, update on table public.student_profiles to authenticated;
grant insert, update on table public.instructor_profiles to authenticated;

-- INSERT needed so non-admin escalation attempts reach RLS (deny), not privilege_deny
grant insert on table public.user_roles to authenticated;

-- Structural academic tables: SELECT only (fixtures seed via service role;
-- admin catalog write smoke tests deferred).

grant insert, update on table public.enrollments to authenticated;
grant insert, update on table public.course_enrollments to authenticated;

grant insert, update on table public.course_modules to authenticated;
grant insert, update on table public.lessons to authenticated;
grant insert, update on table public.lesson_materials to authenticated;

grant insert, update on table public.assignments to authenticated;

-- submissions content UPDATE only (INSERT/score UPDATEs revoked by production
-- Assignment V1 corrective migration — this harness is GRANT-only).
grant update (
  text_content,
  file_url
) on table public.submissions to authenticated;

-- attachment/file DELETE privileges come from production migrations; harness is GRANT-only without DELETE.
grant insert, update on table public.assignment_attachments to authenticated;
grant insert on table public.submission_files to authenticated;

grant insert, update on table public.exams to authenticated;
grant insert, update on table public.exam_results to authenticated;

-- Exams V1 question bank writes (DELETE privileges come from production migration 100020)
grant insert, update on table public.exam_questions to authenticated;
grant insert, update on table public.exam_options to authenticated;
grant insert, update on table public.exam_answer_keys to authenticated;
-- exam_attempts / exam_answers: no authenticated INSERT/UPDATE
-- (start/save/submit/grade/finalize via SECURITY DEFINER RPCs only)

grant insert, update on table public.live_classes to authenticated;
grant insert, update on table public.attendance_records to authenticated;

grant insert, update on table public.lesson_progress to authenticated;

grant insert, update on table public.certificates to authenticated;
grant insert, update on table public.notifications to authenticated;

-- Explicitly excluded (finance — remain locked):
--   public.fee_structures
--   public.invoices
--   public.payments
--   public.payment_transactions
--   public.receipts
