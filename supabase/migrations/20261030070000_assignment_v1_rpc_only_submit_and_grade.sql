-- PPC Assignment V1 Stage 1 corrective — RPC-only student submit + grade.
-- Forward-only. Does not rewrite 202610300610*.sql or recreate tables.
--
-- P1: Revoke authenticated INSERT on public.submissions so students cannot
--     bypass available_from / due_date / allow_late_submissions / max_attempts
--     via direct INSERT. Creation path is create_assignment_submission only.
-- P2: Revoke authenticated UPDATE on grading columns AND on status /
--     submitted_at so those fields cannot be spoofed via direct UPDATE.
--     Grading path is grade_assignment_submission (sets graded_by = auth.uid()).
--     status / submitted_at are set only by DEFINER RPCs (or service_role).
-- Optional: harden DEFINER search_path to include pg_temp.
--
-- Authenticated UPDATE retained (content only, still subject to RLS + triggers):
--   - text_content
--   - file_url
--
-- Preserved:
--   - student / instructor / admin SELECT
--   - service_role full table access (fixtures / admin provisioning)
--   - SECURITY DEFINER RPCs (owner postgres inserts/updates regardless of grants)
--   - existing RLS policies (defense in depth; INSERT policy unused without GRANT)
--   - existing submission rows (no DML)

-- ---------------------------------------------------------------------------
-- P1 — revoke direct INSERT for authenticated
-- Table-level REVOKE does not clear prior column-level INSERT grants; revoke both.
-- ---------------------------------------------------------------------------
revoke insert on table public.submissions from authenticated;
revoke insert (
  assignment_id,
  student_id,
  attempt_number,
  text_content,
  file_url,
  status,
  submitted_at
) on table public.submissions from authenticated;

-- ---------------------------------------------------------------------------
-- P2 — lifecycle + grading columns: RPC / service_role only
-- Table-level REVOKE first; then clear residual column-level UPDATE grants.
-- ---------------------------------------------------------------------------
revoke update on table public.submissions from authenticated;
revoke update (
  score,
  feedback,
  graded_at,
  graded_by,
  status,
  submitted_at
) on table public.submissions from authenticated;

-- Content-only UPDATE for authenticated (idempotent).
-- Instructors remain blocked from rewriting content by
-- enforce_submission_content_immutable_for_instructor.
-- Students remain constrained by submissions_update_own (non-graded statuses,
-- published + enrolled, grade fields null).
grant update (
  text_content,
  file_url
) on table public.submissions to authenticated;

-- Explicit: no authenticated INSERT remains after revoke above.
-- service_role retains default table privileges for fixture/admin inserts
-- and for any privileged provisioning of status / submitted_at / grades.

-- ---------------------------------------------------------------------------
-- Optional hardening — fixed search_path including pg_temp
-- Compatible: both function bodies fully schema-qualify public.* refs.
-- ---------------------------------------------------------------------------
alter function public.create_assignment_submission(uuid, text, text)
  set search_path to public, pg_temp;

alter function public.grade_assignment_submission(uuid, numeric, text)
  set search_path to public, pg_temp;

comment on function public.create_assignment_submission(uuid, text, text) is
  'Atomically creates the next student submission attempt with enrollment/late/max_attempts checks. Sole authenticated creation path; sets status and submitted_at server-side.';

comment on function public.grade_assignment_submission(uuid, numeric, text) is
  'Grades the latest submission attempt for an authorized instructor (or admin). Sole authenticated grading write path (graded_by = auth.uid(); sets status = graded).';
