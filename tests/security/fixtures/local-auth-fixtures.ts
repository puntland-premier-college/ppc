/**
 * Local-only Auth + DB fixtures for the existing RLS matrix.
 * Service-role only. Does not touch finance tables.
 * Does not assert RLS allow/deny — client tests must use authenticated JWTs.
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import {
  assertFixtureSpecValid,
  FIXTURE_CODES,
  FIXTURE_EMAILS,
  FIXTURE_IDS,
  FIXTURE_ROLES,
  FIXTURE_TAG,
  FIXTURE_ACTORS,
  FIXTURE_CLEANUP_ORDER,
  fixtureAuthUserIds,
  fixtureRowIdsByTable,
  type FixtureActor,
  type FixtureTable,
} from "./auth-fixture-spec"
import {
  assertAuthFixturesOptIn,
  assertPpcProjectId,
  createServiceRoleClient,
  mapPostgrestServiceRoleError,
} from "./service-role"

export type FixturePasswordMap = Record<FixtureActor, string>

const ACTOR_PASSWORD_ENV: Record<FixtureActor, string> = {
  student_a: "TEST_STUDENT_A_PASSWORD",
  student_b: "TEST_STUDENT_B_PASSWORD",
  instructor_a: "TEST_INSTRUCTOR_A_PASSWORD",
  instructor_b: "TEST_INSTRUCTOR_B_PASSWORD",
  admin: "TEST_ADMIN_PASSWORD",
}

/** Resolve per-actor passwords (shared PPC_RLS_FIXTURE_PASSWORD fallback). Never logs values. */
export function loadFixturePasswords(): FixturePasswordMap {
  const shared = process.env.PPC_RLS_FIXTURE_PASSWORD?.trim()
  const out = {} as FixturePasswordMap

  for (const actor of FIXTURE_ACTORS) {
    const specific = process.env[ACTOR_PASSWORD_ENV[actor]]?.trim()
    const password = specific || shared
    if (!password || password.length < 8) {
      throw new Error(
        `Missing password for ${actor}. Set ${ACTOR_PASSWORD_ENV[actor]} or PPC_RLS_FIXTURE_PASSWORD (min 8 chars).`,
      )
    }
    out[actor] = password
  }

  return out
}

export type LocalAuthFixtureResult = {
  tag: typeof FIXTURE_TAG
  userIds: Record<FixtureActor, string>
  offeringAId: string
  offeringBId: string
  courseBModuleId: string
  submissionAId: string
  enrollmentAId: string
  enrollmentBId: string
}

function pkColumn(table: FixtureTable): string {
  if (table === "student_profiles" || table === "instructor_profiles") {
    return "user_id"
  }
  return "id"
}

async function deleteRowsByIds(
  admin: SupabaseClient,
  table: FixtureTable,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return
  const column = pkColumn(table)
  const { error } = await admin.from(table).delete().in(column, ids)
  if (error) {
    throw mapPostgrestServiceRoleError(`Cleanup delete on ${table} failed`, error)
  }
}

async function deleteUserRolesForFixtureUsers(admin: SupabaseClient): Promise<void> {
  const userIds = fixtureAuthUserIds()
  const { error } = await admin.from("user_roles").delete().in("user_id", userIds)
  if (error) {
    throw mapPostgrestServiceRoleError("Cleanup delete on user_roles failed", error)
  }
}

const FIXTURE_EXAM_IDS = [
  FIXTURE_IDS.examOpenA,
  FIXTURE_IDS.examDraftA,
  FIXTURE_IDS.examOpenB,
] as const

/**
 * Deletes answers then attempts for fixture exams (runtime RPC rows lack fixed IDs).
 * No-ops when CBT tables are not migrated yet.
 */
async function cleanupExamAttemptsForFixtureExams(
  admin: SupabaseClient,
): Promise<void> {
  const { data: attempts, error: listErr } = await admin
    .from("exam_attempts")
    .select("id")
    .in("exam_id", [...FIXTURE_EXAM_IDS])

  if (listErr) {
    const msg = (listErr.message ?? "").toLowerCase()
    if (
      msg.includes("does not exist") ||
      msg.includes("schema cache") ||
      msg.includes("could not find")
    ) {
      return
    }
    throw mapPostgrestServiceRoleError("Cleanup list exam_attempts failed", listErr)
  }

  const attemptIds = (attempts ?? []).map((row) => row.id as string)
  if (attemptIds.length === 0) return

  const { error: ansErr } = await admin
    .from("exam_answers")
    .delete()
    .in("attempt_id", attemptIds)
  if (ansErr) {
    throw mapPostgrestServiceRoleError("Cleanup delete exam_answers failed", ansErr)
  }

  const { error: attErr } = await admin
    .from("exam_attempts")
    .delete()
    .in("id", attemptIds)
  if (attErr) {
    throw mapPostgrestServiceRoleError("Cleanup delete exam_attempts failed", attErr)
  }
}

async function deleteAuthUserIgnoringMissing(
  admin: SupabaseClient,
  userId: string,
  label: string,
): Promise<void> {
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error && !/not found|User not found/i.test(error.message)) {
    throw new Error(`Auth deleteUser(${label}) failed: ${error.message}`)
  }
}

/**
 * Delete Auth users whose email is one of the five fixture emails.
 * Bounded pagination — never deletes unrelated users.
 */
async function deleteFixtureAuthUsersByEmail(
  admin: SupabaseClient,
): Promise<void> {
  const fixtureEmails = new Set(
    FIXTURE_ACTORS.map((actor) => FIXTURE_EMAILS[actor].toLowerCase()),
  )
  const perPage = 200
  const maxPages = 50

  for (let page = 1; page <= maxPages; page += 1) {
    const { data: listed, error: listErr } = await admin.auth.admin.listUsers({
      page,
      perPage,
    })
    if (listErr) {
      throw new Error(`Auth listUsers failed during cleanup: ${listErr.message}`)
    }

    const users = listed.users ?? []
    for (const user of users) {
      const email = user.email?.toLowerCase()
      if (email && fixtureEmails.has(email)) {
        await deleteAuthUserIgnoringMissing(admin, user.id, email)
      }
    }

    if (users.length < perPage) {
      return
    }
  }

  throw new Error(
    `Auth listUsers exceeded bounded pagination (${maxPages} × ${perPage}). Refusing further fixture-email cleanup.`,
  )
}

/**
 * Delete only fixture-owned public rows (deterministic FIXTURE_IDS), then Auth users.
 * Safe to call when partially applied. Never truncates. Never deletes by business code alone.
 *
 * Fail-closed: requires opt-in + project_id, then always builds a verified local
 * service-role client (no injected-client bypass — URL cannot be trusted from a stub).
 */
export async function cleanupLocalAuthFixtures(): Promise<void> {
  assertAuthFixturesOptIn()
  assertPpcProjectId()
  assertFixtureSpecValid()

  const client = createServiceRoleClient()
  const byTable = fixtureRowIdsByTable()

  // Runtime RPCs create attempt/answer rows under fixture exams — clear by exam_id first.
  await cleanupExamAttemptsForFixtureExams(client)

  for (const table of FIXTURE_CLEANUP_ORDER) {
    if (table === "user_roles") {
      await deleteUserRolesForFixtureUsers(client)
      continue
    }
    await deleteRowsByIds(client, table, byTable[table])
  }

  for (const userId of fixtureAuthUserIds()) {
    await deleteAuthUserIgnoringMissing(client, userId, userId)
  }

  await deleteFixtureAuthUsersByEmail(client)
}

async function createAuthUsers(
  admin: SupabaseClient,
  passwords: FixturePasswordMap,
): Promise<void> {
  for (const actor of FIXTURE_ACTORS) {
    const id = FIXTURE_IDS.users[actor]
    const email = FIXTURE_EMAILS[actor]
    const { error } = await admin.auth.admin.createUser({
      id,
      email,
      password: passwords[actor],
      email_confirm: true,
      app_metadata: {
        ppc_fixture: FIXTURE_TAG,
        ppc_actor: actor,
      },
    })
    if (error) {
      throw new Error(`createUser(${actor}) failed: ${error.message}`)
    }
  }
}

async function insertIdentityRows(admin: SupabaseClient): Promise<void> {
  const u = FIXTURE_IDS.users

  const profiles = FIXTURE_ACTORS.map((actor) => ({
    id: u[actor],
    full_name: `RLS Fixture ${actor}`,
    email: FIXTURE_EMAILS[actor],
    status: "active" as const,
    country: "Somalia",
  }))

  const { error: profileErr } = await admin.from("profiles").insert(profiles)
  if (profileErr) {
    throw new Error(`insert profiles failed: ${profileErr.message}`)
  }

  const { error: studentErr } = await admin.from("student_profiles").insert([
    {
      user_id: u.student_a,
      student_number: FIXTURE_CODES.studentNumberA,
      status: "active",
    },
    {
      user_id: u.student_b,
      student_number: FIXTURE_CODES.studentNumberB,
      status: "active",
    },
  ])
  if (studentErr) {
    throw new Error(`insert student_profiles failed: ${studentErr.message}`)
  }

  const { error: instructorErr } = await admin.from("instructor_profiles").insert([
    {
      user_id: u.instructor_a,
      instructor_number: FIXTURE_CODES.instructorNumberA,
      specialization: "RLS Fixture A",
      status: "active",
    },
    {
      user_id: u.instructor_b,
      instructor_number: FIXTURE_CODES.instructorNumberB,
      specialization: "RLS Fixture B",
      status: "active",
    },
  ])
  if (instructorErr) {
    throw new Error(`insert instructor_profiles failed: ${instructorErr.message}`)
  }

  const roles = FIXTURE_ACTORS.map((actor) => ({
    user_id: u[actor],
    role: FIXTURE_ROLES[actor],
  }))
  const { error: roleErr } = await admin.from("user_roles").insert(roles)
  if (roleErr) {
    throw new Error(`insert user_roles failed: ${roleErr.message}`)
  }
}

async function insertAcademicGraph(admin: SupabaseClient): Promise<void> {
  const u = FIXTURE_IDS.users

  const { error: programErr } = await admin.from("programs").insert({
    id: FIXTURE_IDS.program,
    code: FIXTURE_CODES.programCode,
    name: "RLS Harness Program",
    program_type: "bachelor",
    status: "active",
  })
  if (programErr) {
    throw new Error(`insert programs failed: ${programErr.message}`)
  }

  const { error: yearErr } = await admin.from("academic_years").insert({
    id: FIXTURE_IDS.academicYear,
    name: "RLS Year 1",
    status: "active",
  })
  if (yearErr) {
    throw new Error(`insert academic_years failed: ${yearErr.message}`)
  }

  const { error: semesterErr } = await admin.from("semesters").insert({
    id: FIXTURE_IDS.semester,
    academic_year_id: FIXTURE_IDS.academicYear,
    name: "RLS Semester 1",
    semester_number: 1,
    status: "active",
  })
  if (semesterErr) {
    throw new Error(`insert semesters failed: ${semesterErr.message}`)
  }

  const { error: coursesErr } = await admin.from("courses").insert([
    {
      id: FIXTURE_IDS.courseA,
      code: FIXTURE_CODES.courseACode,
      title: "RLS Course A",
      status: "active",
    },
    {
      id: FIXTURE_IDS.courseB,
      code: FIXTURE_CODES.courseBCode,
      title: "RLS Course B",
      status: "active",
    },
  ])
  if (coursesErr) {
    throw new Error(`insert courses failed: ${coursesErr.message}`)
  }

  // Offering A → Instructor A; Offering B → Instructor B (same semester, two courses).
  const { error: offeringsErr } = await admin.from("course_offerings").insert([
    {
      id: FIXTURE_IDS.offeringA,
      course_id: FIXTURE_IDS.courseA,
      semester_id: FIXTURE_IDS.semester,
      program_id: FIXTURE_IDS.program,
      instructor_id: u.instructor_a,
      status: "active",
    },
    {
      id: FIXTURE_IDS.offeringB,
      course_id: FIXTURE_IDS.courseB,
      semester_id: FIXTURE_IDS.semester,
      program_id: FIXTURE_IDS.program,
      instructor_id: u.instructor_b,
      status: "active",
    },
  ])
  if (offeringsErr) {
    throw new Error(`insert course_offerings failed: ${offeringsErr.message}`)
  }

  // Module on Course B only — Student A is not enrolled → E4 deny on course_modules.
  const { error: moduleErr } = await admin.from("course_modules").insert({
    id: FIXTURE_IDS.moduleB,
    course_id: FIXTURE_IDS.courseB,
    title: "RLS Module B (unenrolled for Student A)",
    sort_order: 1,
  })
  if (moduleErr) {
    throw new Error(`insert course_modules failed: ${moduleErr.message}`)
  }
}

async function insertEnrollmentsAndSubmission(admin: SupabaseClient): Promise<void> {
  const u = FIXTURE_IDS.users

  const { error: enrollErr } = await admin.from("enrollments").insert([
    {
      id: FIXTURE_IDS.enrollmentA,
      student_id: u.student_a,
      program_id: FIXTURE_IDS.program,
      academic_year_id: FIXTURE_IDS.academicYear,
      semester_id: FIXTURE_IDS.semester,
      status: "active",
    },
    {
      id: FIXTURE_IDS.enrollmentB,
      student_id: u.student_b,
      program_id: FIXTURE_IDS.program,
      academic_year_id: FIXTURE_IDS.academicYear,
      semester_id: FIXTURE_IDS.semester,
      status: "active",
    },
  ])
  if (enrollErr) {
    throw new Error(`insert enrollments failed: ${enrollErr.message}`)
  }

  // Student A → Offering A only; Student B → Offering B only.
  const { error: ceErr } = await admin.from("course_enrollments").insert([
    {
      id: FIXTURE_IDS.courseEnrollmentA,
      enrollment_id: FIXTURE_IDS.enrollmentA,
      course_offering_id: FIXTURE_IDS.offeringA,
      status: "enrolled",
    },
    {
      id: FIXTURE_IDS.courseEnrollmentB,
      enrollment_id: FIXTURE_IDS.enrollmentB,
      course_offering_id: FIXTURE_IDS.offeringB,
      status: "enrolled",
    },
  ])
  if (ceErr) {
    throw new Error(`insert course_enrollments failed: ${ceErr.message}`)
  }

  const now = Date.now()
  const day = 24 * 60 * 60 * 1000
  const { error: assignmentErr } = await admin.from("assignments").insert([
    {
      id: FIXTURE_IDS.assignmentA,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Assignment A",
      max_score: 100,
      submission_type: "text",
      status: "published",
      allow_late_submissions: false,
      created_by: u.instructor_a,
    },
    {
      id: FIXTURE_IDS.assignmentDraft,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Assignment Draft",
      max_score: 100,
      submission_type: "text",
      status: "draft",
      created_by: u.instructor_a,
    },
    {
      id: FIXTURE_IDS.assignmentB,
      course_offering_id: FIXTURE_IDS.offeringB,
      title: "RLS Assignment B",
      max_score: 100,
      submission_type: "text",
      status: "published",
      created_by: u.instructor_b,
    },
    {
      id: FIXTURE_IDS.assignmentLateClosed,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Late Closed",
      max_score: 100,
      submission_type: "text",
      status: "published",
      due_date: new Date(now - day).toISOString(),
      allow_late_submissions: false,
      created_by: u.instructor_a,
    },
    {
      id: FIXTURE_IDS.assignmentLateOpen,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Late Open",
      max_score: 100,
      submission_type: "text",
      status: "published",
      due_date: new Date(now - day).toISOString(),
      allow_late_submissions: true,
      created_by: u.instructor_a,
    },
    {
      id: FIXTURE_IDS.assignmentFuture,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Future Available",
      max_score: 100,
      submission_type: "text",
      status: "published",
      available_from: new Date(now + day).toISOString(),
      due_date: new Date(now + 7 * day).toISOString(),
      created_by: u.instructor_a,
    },
    {
      id: FIXTURE_IDS.assignmentMaxAttempts,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Max Attempts",
      max_score: 50,
      submission_type: "text",
      status: "published",
      max_attempts: 2,
      created_by: u.instructor_a,
    },
    {
      id: FIXTURE_IDS.assignmentConcurrentLimit,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Concurrent Max Attempts",
      max_score: 50,
      submission_type: "text",
      status: "published",
      max_attempts: 1,
      created_by: u.instructor_a,
    },
  ])
  if (assignmentErr) {
    throw new Error(`insert assignments failed: ${assignmentErr.message}`)
  }

  // Triggers require Student A enrolled in Offering A (satisfied above).
  const { error: submissionErr } = await admin.from("submissions").insert({
    id: FIXTURE_IDS.submissionA,
    assignment_id: FIXTURE_IDS.assignmentA,
    student_id: u.student_a,
    attempt_number: 1,
    text_content: "RLS fixture submission A",
    status: "submitted",
    submitted_at: new Date().toISOString(),
  })
  if (submissionErr) {
    throw new Error(`insert submissions failed: ${submissionErr.message}`)
  }

  const { error: attachmentErr } = await admin.from("assignment_attachments").insert({
    id: FIXTURE_IDS.assignmentAttachmentA,
    assignment_id: FIXTURE_IDS.assignmentA,
    file_name: "brief.pdf",
    storage_path: `fixtures/${FIXTURE_IDS.assignmentA}/brief.pdf`,
    file_type: "application/pdf",
    file_size: 1024,
    uploaded_by: u.instructor_a,
  })
  if (attachmentErr) {
    throw new Error(`insert assignment_attachments failed: ${attachmentErr.message}`)
  }

  const { error: fileErr } = await admin.from("submission_files").insert({
    id: FIXTURE_IDS.submissionFileA,
    submission_id: FIXTURE_IDS.submissionA,
    file_name: "answer.pdf",
    storage_path: `fixtures/${FIXTURE_IDS.submissionA}/answer.pdf`,
    file_type: "application/pdf",
    file_size: 2048,
  })
  if (fileErr) {
    throw new Error(`insert submission_files failed: ${fileErr.message}`)
  }

  await insertExamCbtGraph(admin)
}

/**
 * Exams V1 CBT seed: open exam on Offering A (Student A), draft on A,
 * open exam on Offering B (Student B). Questions/options/keys on Open A only.
 * Published exam_result on Open A for Student A (scorebook compatibility).
 */
async function insertExamCbtGraph(admin: SupabaseClient): Promise<void> {
  const u = FIXTURE_IDS.users
  // Availability window opened 10 minutes ago (UTC); duration 180 keeps start/submit valid for the suite.
  const opened = new Date(Date.now() - 10 * 60 * 1000)
  const examDate = opened.toISOString().slice(0, 10)
  const startTime = opened.toISOString().slice(11, 19)
  const durationMinutes = 180

  const { error: examsErr } = await admin.from("exams").insert([
    {
      id: FIXTURE_IDS.examOpenA,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Exam Open A",
      exam_type: "quiz",
      exam_date: examDate,
      start_time: startTime,
      duration_minutes: durationMinutes,
      max_score: 40,
      status: "open",
      instructions: "CBT fixture exam A",
    },
    {
      id: FIXTURE_IDS.examDraftA,
      course_offering_id: FIXTURE_IDS.offeringA,
      title: "RLS Exam Draft A",
      exam_type: "quiz",
      exam_date: null,
      start_time: null,
      duration_minutes: 30,
      max_score: 20,
      status: "draft",
    },
    {
      id: FIXTURE_IDS.examOpenB,
      course_offering_id: FIXTURE_IDS.offeringB,
      title: "RLS Exam Open B",
      exam_type: "quiz",
      exam_date: examDate,
      start_time: startTime,
      duration_minutes: durationMinutes,
      max_score: 20,
      status: "open",
    },
  ])
  if (examsErr) {
    throw new Error(`insert exams failed: ${examsErr.message}`)
  }

  const { error: questionsErr } = await admin.from("exam_questions").insert([
    {
      id: FIXTURE_IDS.examQuestionMcq,
      exam_id: FIXTURE_IDS.examOpenA,
      question_type: "multiple_choice",
      prompt: "MCQ: 2+2?",
      points: 10,
      sort_order: 1,
    },
    {
      id: FIXTURE_IDS.examQuestionTf,
      exam_id: FIXTURE_IDS.examOpenA,
      question_type: "true_false",
      prompt: "TF: The sky is blue.",
      points: 10,
      sort_order: 2,
    },
    {
      id: FIXTURE_IDS.examQuestionShort,
      exam_id: FIXTURE_IDS.examOpenA,
      question_type: "short_answer",
      prompt: "Short: Name the capital of Puntland.",
      points: 10,
      sort_order: 3,
    },
    {
      id: FIXTURE_IDS.examQuestionEssay,
      exam_id: FIXTURE_IDS.examOpenA,
      question_type: "essay",
      prompt: "Essay: Discuss e-learning.",
      points: 10,
      sort_order: 4,
    },
  ])
  if (questionsErr) {
    throw new Error(`insert exam_questions failed: ${questionsErr.message}`)
  }

  const { error: optionsErr } = await admin.from("exam_options").insert([
    {
      id: FIXTURE_IDS.examOptionMcqCorrect,
      question_id: FIXTURE_IDS.examQuestionMcq,
      label: "4",
      sort_order: 1,
    },
    {
      id: FIXTURE_IDS.examOptionMcqWrong,
      question_id: FIXTURE_IDS.examQuestionMcq,
      label: "5",
      sort_order: 2,
    },
    {
      id: FIXTURE_IDS.examOptionTfTrue,
      question_id: FIXTURE_IDS.examQuestionTf,
      label: "True",
      sort_order: 1,
    },
    {
      id: FIXTURE_IDS.examOptionTfFalse,
      question_id: FIXTURE_IDS.examQuestionTf,
      label: "False",
      sort_order: 2,
    },
  ])
  if (optionsErr) {
    throw new Error(`insert exam_options failed: ${optionsErr.message}`)
  }

  const { error: keysErr } = await admin.from("exam_answer_keys").insert([
    {
      question_id: FIXTURE_IDS.examQuestionMcq,
      correct_option_id: FIXTURE_IDS.examOptionMcqCorrect,
      expected_answer: null,
    },
    {
      question_id: FIXTURE_IDS.examQuestionTf,
      correct_option_id: FIXTURE_IDS.examOptionTfTrue,
      expected_answer: null,
    },
    {
      question_id: FIXTURE_IDS.examQuestionShort,
      correct_option_id: null,
      expected_answer: "Garowe",
    },
    {
      question_id: FIXTURE_IDS.examQuestionEssay,
      correct_option_id: null,
      expected_answer: null,
    },
  ])
  if (keysErr) {
    throw new Error(`insert exam_answer_keys failed: ${keysErr.message}`)
  }

  // Scorebook compatibility: published result without CBT attempt.
  const { error: resultErr } = await admin.from("exam_results").insert({
    id: FIXTURE_IDS.examResultPublishedA,
    exam_id: FIXTURE_IDS.examOpenA,
    student_id: u.student_a,
    score: 0,
    status: "published",
    published_at: new Date().toISOString(),
  })
  if (resultErr) {
    throw new Error(`insert exam_results failed: ${resultErr.message}`)
  }
}

/**
 * Idempotent local fixture apply: cleanup fixture-owned rows/users, then recreate.
 * Requires PPC_ALLOW_AUTH_FIXTURES=local-only and local SUPABASE_URL.
 */
export async function setupLocalAuthFixtures(): Promise<LocalAuthFixtureResult> {
  assertAuthFixturesOptIn()
  assertPpcProjectId()
  assertFixtureSpecValid()

  const passwords = loadFixturePasswords()

  // Cleanup always constructs its own verified local service-role client.
  await cleanupLocalAuthFixtures()
  const admin = createServiceRoleClient()
  await createAuthUsers(admin, passwords)
  await insertIdentityRows(admin)
  await insertAcademicGraph(admin)
  await insertEnrollmentsAndSubmission(admin)

  return {
    tag: FIXTURE_TAG,
    userIds: { ...FIXTURE_IDS.users },
    offeringAId: FIXTURE_IDS.offeringA,
    offeringBId: FIXTURE_IDS.offeringB,
    courseBModuleId: FIXTURE_IDS.moduleB,
    submissionAId: FIXTURE_IDS.submissionA,
    enrollmentAId: FIXTURE_IDS.enrollmentA,
    enrollmentBId: FIXTURE_IDS.enrollmentB,
  }
}

/**
 * Cleanup entry with the same fail-closed guards as setup.
 */
export async function teardownLocalAuthFixtures(): Promise<void> {
  assertAuthFixturesOptIn()
  assertPpcProjectId()
  assertFixtureSpecValid()
  await cleanupLocalAuthFixtures()
}
