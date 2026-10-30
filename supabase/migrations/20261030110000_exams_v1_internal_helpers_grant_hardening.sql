-- PPC Exams V1 — revoke direct PostgREST EXECUTE on internal CBT helpers.
-- Forward-only. Does not alter function bodies, SECURITY DEFINER, or search_path.
--
-- Helpers (no auth.uid() of their own) must only run via owning DEFINER RPCs:
--   mark_exam_attempt_expired_if_needed(uuid)
--   auto_grade_objective_answers(uuid)
-- Callers: start_or_resume_exam_attempt, save_exam_answer, submit_exam_attempt,
--          finalize_exam_attempt (all SECURITY DEFINER, owner postgres).
-- Owner retains privileges; service_role grants are left unchanged.

revoke all on function public.mark_exam_attempt_expired_if_needed(uuid)
  from public, anon, authenticated;

revoke all on function public.auto_grade_objective_answers(uuid)
  from public, anon, authenticated;

comment on function public.mark_exam_attempt_expired_if_needed(uuid) is
  'Internal CBT helper. Not executable by anon/authenticated; called only from owning SECURITY DEFINER exam RPCs.';

comment on function public.auto_grade_objective_answers(uuid) is
  'Internal CBT helper. Not executable by anon/authenticated; called only from owning SECURITY DEFINER exam RPCs.';
