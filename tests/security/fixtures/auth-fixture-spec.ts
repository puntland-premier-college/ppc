/**
 * Pure Auth + RLS fixture specification (no I/O, no service-role usage).
 * Deterministic IDs for local harness only (rls-harness-v1).
 */

export const FIXTURE_TAG = "rls-harness-v1" as const

/** Matrix actors that require Auth users + profiles. */
export const FIXTURE_ACTORS = [
  "student_a",
  "student_b",
  "instructor_a",
  "instructor_b",
  "admin",
] as const

export type FixtureActor = (typeof FIXTURE_ACTORS)[number]

/**
 * Fixed UUIDs — valid RFC-4122 variant bits (version nibble 4, variant 8).
 * Auth Admin createUser accepts an explicit id matching auth.users PK.
 */
export const FIXTURE_IDS = {
  users: {
    student_a: "a1000000-0000-4000-8000-000000000001",
    student_b: "a1000000-0000-4000-8000-000000000002",
    instructor_a: "a1000000-0000-4000-8000-000000000003",
    instructor_b: "a1000000-0000-4000-8000-000000000004",
    admin: "a1000000-0000-4000-8000-000000000005",
  },
  program: "b2000000-0000-4000-8000-000000000001",
  academicYear: "b2000000-0000-4000-8000-000000000002",
  semester: "b2000000-0000-4000-8000-000000000003",
  courseA: "b2000000-0000-4000-8000-000000000011",
  courseB: "b2000000-0000-4000-8000-000000000012",
  offeringA: "b2000000-0000-4000-8000-000000000021",
  offeringB: "b2000000-0000-4000-8000-000000000022",
  moduleB: "b2000000-0000-4000-8000-000000000031",
  enrollmentA: "b2000000-0000-4000-8000-000000000041",
  enrollmentB: "b2000000-0000-4000-8000-000000000042",
  courseEnrollmentA: "b2000000-0000-4000-8000-000000000051",
  courseEnrollmentB: "b2000000-0000-4000-8000-000000000052",
  assignmentA: "b2000000-0000-4000-8000-000000000061",
  assignmentDraft: "b2000000-0000-4000-8000-000000000062",
  assignmentB: "b2000000-0000-4000-8000-000000000063",
  assignmentLateClosed: "b2000000-0000-4000-8000-000000000064",
  assignmentLateOpen: "b2000000-0000-4000-8000-000000000065",
  assignmentFuture: "b2000000-0000-4000-8000-000000000066",
  assignmentMaxAttempts: "b2000000-0000-4000-8000-000000000067",
  /** max_attempts=1 — concurrent RPC race fixture (no seed submissions). */
  assignmentConcurrentLimit: "b2000000-0000-4000-8000-000000000068",
  submissionA: "b2000000-0000-4000-8000-000000000071",
  submissionFileA: "b2000000-0000-4000-8000-000000000081",
  assignmentAttachmentA: "b2000000-0000-4000-8000-000000000091",
  /** Exams V1 CBT — Offering A (Student A / Instructor A) */
  examOpenA: "b2000000-0000-4000-8000-0000000000e1",
  examDraftA: "b2000000-0000-4000-8000-0000000000e2",
  examOpenB: "b2000000-0000-4000-8000-0000000000e3",
  examQuestionMcq: "b2000000-0000-4000-8000-0000000000e4",
  examQuestionTf: "b2000000-0000-4000-8000-0000000000e5",
  examQuestionShort: "b2000000-0000-4000-8000-0000000000e6",
  examQuestionEssay: "b2000000-0000-4000-8000-0000000000e7",
  examOptionMcqCorrect: "b2000000-0000-4000-8000-0000000000e8",
  examOptionMcqWrong: "b2000000-0000-4000-8000-0000000000e9",
  examOptionTfTrue: "b2000000-0000-4000-8000-0000000000ea",
  examOptionTfFalse: "b2000000-0000-4000-8000-0000000000eb",
  examResultPublishedA: "b2000000-0000-4000-8000-0000000000ec",
} as const

export const FIXTURE_EMAILS: Record<FixtureActor, string> = {
  student_a: "rls-student-a@example.test",
  student_b: "rls-student-b@example.test",
  instructor_a: "rls-instructor-a@example.test",
  instructor_b: "rls-instructor-b@example.test",
  admin: "rls-admin@example.test",
}

export const FIXTURE_ROLES: Record<FixtureActor, "student" | "instructor" | "admin"> = {
  student_a: "student",
  student_b: "student",
  instructor_a: "instructor",
  instructor_b: "instructor",
  admin: "admin",
}

/**
 * Business codes used for insert uniqueness on local setup only.
 * Cleanup must NOT delete by these codes alone — use FIXTURE_IDS / fixture emails.
 */
export const FIXTURE_CODES = {
  programCode: "RLS1",
  courseACode: "RLS101",
  courseBCode: "RLS102",
  studentNumberA: "RLS-STU-A",
  studentNumberB: "RLS-STU-B",
  instructorNumberA: "RLS-INS-A",
  instructorNumberB: "RLS-INS-B",
} as const

/** Tables this fixture may write. Finance is intentionally absent. */
export const FIXTURE_TABLES = [
  "profiles",
  "student_profiles",
  "instructor_profiles",
  "user_roles",
  "programs",
  "academic_years",
  "semesters",
  "courses",
  "course_offerings",
  "course_modules",
  "enrollments",
  "course_enrollments",
  "assignments",
  "submissions",
  "assignment_attachments",
  "submission_files",
  "exams",
  "exam_questions",
  "exam_options",
  "exam_answer_keys",
  "exam_attempts",
  "exam_answers",
  "exam_results",
] as const

export type FixtureTable = (typeof FIXTURE_TABLES)[number]

/**
 * DELETE order for fixture rows only (respects ON DELETE RESTRICT FKs).
 * Auth users are deleted after public rows.
 */
export const FIXTURE_CLEANUP_ORDER: readonly FixtureTable[] = [
  "exam_answers",
  "exam_answer_keys",
  "exam_options",
  "exam_attempts",
  "exam_questions",
  "exam_results",
  "exams",
  "submission_files",
  "assignment_attachments",
  "submissions",
  "assignments",
  "course_enrollments",
  "enrollments",
  "course_offerings",
  "course_modules",
  "courses",
  "semesters",
  "academic_years",
  "programs",
  "user_roles",
  "student_profiles",
  "instructor_profiles",
  "profiles",
] as const

/** Existing matrix case ids that require this fixture graph. */
export const MATRIX_CASES_REQUIRING_FIXTURES = [
  "I2-STUDENT-A-READ-STUDENT-B-PROFILE",
  "E4-STUDENT-A-UNENROLLED-OFFERING",
  "S5-INSTRUCTOR-B-GRADE-OFFERING-A",
  "I4-STUDENT-INSERT-USER-ROLES",
  "I3-STUDENT-UPDATE-PROFILE-STATUS",
  "A1-ADMIN-SELECT-ENROLLMENTS",
  "S1-STUDENT-A-OWN-SUBMISSION",
  "ASG-V1-STUDENT-PUBLISHED-SELECT",
  "ASG-V1-STUDENT-DRAFT-DENY",
  "ASG-V1-STUDENT-OTHER-OFFERING-DENY",
  "ASG-V1-SUBMIT-DRAFT-DENY",
  "ASG-V1-SUBMIT-BEFORE-AVAILABLE-DENY",
  "ASG-V1-SUBMIT-LATE-DISABLED-DENY",
  "ASG-V1-SUBMIT-LATE-ALLOWED",
  "ASG-V1-SUBMIT-RPC-OK",
  "ASG-V1-DIRECT-INSERT-DENY",
  "ASG-V1-SPOOF-STUDENT-INSERT-DENY",
  "ASG-V1-MAX-ATTEMPTS",
  "ASG-V1-ATTEMPT-SEQUENCE",
  "ASG-V1-CONCURRENT-MAX-ATTEMPTS",
  "ASG-V1-CROSS-STUDENT-SUBMISSION-DENY",
  "ASG-V1-STUDENT-GRADE-FIELD-DENY",
  "ASG-V1-STUDENT-STATUS-TIMESTAMP-DENY",
  "ASG-V1-GRADED-BY-SPOOF-DENY",
  "ASG-V1-INSTRUCTOR-B-GRADE-DENY",
  "ASG-V1-GRADE-OLD-ATTEMPT-DENY",
  "ASG-V1-SCORE-MAX",
  "ASG-V1-SUBMISSION-FILE-CROSS-DENY",
  "ASG-V1-INSTRUCTOR-SELECT-OFFERING",
  "ASG-V1-STUDENT-OWN-READ",
] as const

/** Finance tables — fixtures must never insert or grant here. */
export const FINANCE_TABLES = [
  "fee_structures",
  "invoices",
  "payments",
  "payment_transactions",
  "receipts",
] as const

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export type FixtureSpecIssue = { path: string; message: string }

/** Widens distinct UUID literals so equality checks remain executable. */
function idsMatch(left: string, right: string) {
  return left === right
}

/** Static validation — safe to run without a database. */
export function validateFixtureSpec(): FixtureSpecIssue[] {
  const issues: FixtureSpecIssue[] = []

  const allIds = collectAllIds()
  const seen = new Set<string>()
  for (const { path, id } of allIds) {
    if (!UUID_RE.test(id)) {
      issues.push({ path, message: `invalid UUID: ${id}` })
    }
    if (seen.has(id)) {
      issues.push({ path, message: `duplicate UUID: ${id}` })
    }
    seen.add(id)
  }

  for (const actor of FIXTURE_ACTORS) {
    const email = FIXTURE_EMAILS[actor]
    if (!email.startsWith("rls-") || !email.endsWith("@example.test")) {
      issues.push({
        path: `emails.${actor}`,
        message: `expected rls-*@example.test, got ${email}`,
      })
    }
  }

  for (const table of FINANCE_TABLES) {
    if ((FIXTURE_TABLES as readonly string[]).includes(table)) {
      issues.push({
        path: "tables",
        message: `finance table ${table} must not appear in FIXTURE_TABLES`,
      })
    }
  }

  for (const table of FIXTURE_TABLES) {
    if (!FIXTURE_CLEANUP_ORDER.includes(table)) {
      issues.push({
        path: "cleanup",
        message: `table ${table} missing from FIXTURE_CLEANUP_ORDER`,
      })
    }
  }

  // Graph consistency checks matching Stage 2–5 FKs / triggers.
  // Compare as strings so distinct UUID literals stay checkable at runtime.
  if (idsMatch(FIXTURE_IDS.offeringA, FIXTURE_IDS.offeringB)) {
    issues.push({ path: "offerings", message: "offering A and B must differ" })
  }
  if (idsMatch(FIXTURE_IDS.courseA, FIXTURE_IDS.courseB)) {
    issues.push({ path: "courses", message: "course A and B must differ" })
  }

  // Student A enrollment → Offering A only; module on Course B for E4 deny.
  // Instructor A owns Offering A assignment; Instructor B grades deny on S5.
  const expectedLinks = [
    {
      path: "offeringA.instructor",
      ok: !idsMatch(FIXTURE_IDS.users.instructor_a, FIXTURE_IDS.users.instructor_b),
    },
    {
      path: "actors",
      ok: FIXTURE_ACTORS.length === 5,
    },
  ]
  for (const link of expectedLinks) {
    if (!link.ok) {
      issues.push({ path: link.path, message: "failed consistency check" })
    }
  }

  return issues
}

export function assertFixtureSpecValid(): void {
  const issues = validateFixtureSpec()
  if (issues.length > 0) {
    const detail = issues.map((i) => `${i.path}: ${i.message}`).join("; ")
    throw new Error(`Invalid auth fixture spec: ${detail}`)
  }
}

function collectAllIds(): { path: string; id: string }[] {
  const out: { path: string; id: string }[] = []
  for (const [key, id] of Object.entries(FIXTURE_IDS.users)) {
    out.push({ path: `users.${key}`, id })
  }
  for (const [key, value] of Object.entries(FIXTURE_IDS)) {
    if (key === "users") continue
    out.push({ path: key, id: value as string })
  }
  return out
}

/** Row id map used by cleanup (table → primary key values owned by this fixture). */
export function fixtureRowIdsByTable(): Record<FixtureTable, string[]> {
  const u = FIXTURE_IDS.users
  return {
    exam_answers: [], // attempts/answers created by runtime RPCs; cleaned by attempt FK delete order via attempts table ids when present
    exam_answer_keys: [
      FIXTURE_IDS.examQuestionMcq,
      FIXTURE_IDS.examQuestionTf,
      FIXTURE_IDS.examQuestionShort,
      FIXTURE_IDS.examQuestionEssay,
    ],
    exam_options: [
      FIXTURE_IDS.examOptionMcqCorrect,
      FIXTURE_IDS.examOptionMcqWrong,
      FIXTURE_IDS.examOptionTfTrue,
      FIXTURE_IDS.examOptionTfFalse,
    ],
    exam_attempts: [], // runtime-created; cleanupLocalAuthFixtures also deletes by exam_id
    exam_questions: [
      FIXTURE_IDS.examQuestionMcq,
      FIXTURE_IDS.examQuestionTf,
      FIXTURE_IDS.examQuestionShort,
      FIXTURE_IDS.examQuestionEssay,
    ],
    exam_results: [FIXTURE_IDS.examResultPublishedA],
    exams: [
      FIXTURE_IDS.examOpenA,
      FIXTURE_IDS.examDraftA,
      FIXTURE_IDS.examOpenB,
    ],
    submission_files: [FIXTURE_IDS.submissionFileA],
    assignment_attachments: [FIXTURE_IDS.assignmentAttachmentA],
    submissions: [FIXTURE_IDS.submissionA],
    assignments: [
      FIXTURE_IDS.assignmentA,
      FIXTURE_IDS.assignmentDraft,
      FIXTURE_IDS.assignmentB,
      FIXTURE_IDS.assignmentLateClosed,
      FIXTURE_IDS.assignmentLateOpen,
      FIXTURE_IDS.assignmentFuture,
      FIXTURE_IDS.assignmentMaxAttempts,
      FIXTURE_IDS.assignmentConcurrentLimit,
    ],
    course_enrollments: [FIXTURE_IDS.courseEnrollmentA, FIXTURE_IDS.courseEnrollmentB],
    enrollments: [FIXTURE_IDS.enrollmentA, FIXTURE_IDS.enrollmentB],
    course_offerings: [FIXTURE_IDS.offeringA, FIXTURE_IDS.offeringB],
    course_modules: [FIXTURE_IDS.moduleB],
    courses: [FIXTURE_IDS.courseA, FIXTURE_IDS.courseB],
    semesters: [FIXTURE_IDS.semester],
    academic_years: [FIXTURE_IDS.academicYear],
    programs: [FIXTURE_IDS.program],
    user_roles: [], // composite PK — deleted by user_id list
    student_profiles: [u.student_a, u.student_b],
    instructor_profiles: [u.instructor_a, u.instructor_b],
    profiles: [u.student_a, u.student_b, u.instructor_a, u.instructor_b, u.admin],
  }
}

export function fixtureAuthUserIds(): string[] {
  return FIXTURE_ACTORS.map((actor) => FIXTURE_IDS.users[actor])
}
