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
-- SELECT: all 23 non-finance application tables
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
grant select on table public.exams to authenticated;
grant select on table public.exam_results to authenticated;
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
grant insert, update on table public.submissions to authenticated;

grant insert, update on table public.exams to authenticated;
grant insert, update on table public.exam_results to authenticated;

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
