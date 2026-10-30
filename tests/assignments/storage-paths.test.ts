import { describe, expect, it } from "vitest"
import {
  ASSIGNMENTS_ROOT,
  ATTACHMENTS_SEGMENT,
  PPC_STORAGE_BUCKET,
  SUBMISSIONS_SEGMENT,
} from "@/lib/assignments/storage-config"
import {
  assertCanonicalStoragePath,
  buildAssignmentAttachmentPath,
  buildSubmissionFilePath,
  parseAssignmentStoragePath,
  sanitizeStorageFilename,
} from "@/lib/assignments/storage-paths"

const ASSIGNMENT_ID = "b2000000-0000-4000-8000-000000000061"
const SUBMISSION_ID = "b2000000-0000-4000-8000-000000000071"
const STUDENT_ID = "a1000000-0000-4000-8000-000000000001"
const OBJECT_ID = "c3000000-0000-4000-8000-000000000099"

describe("Assignment V1 storage paths", () => {
  it("builds canonical attachment paths under assignments/attachments", () => {
    const path = buildAssignmentAttachmentPath({
      assignmentId: ASSIGNMENT_ID,
      originalFilename: "Brief Report.PDF",
      objectId: OBJECT_ID,
    })
    expect(path).toBe(
      `${ASSIGNMENTS_ROOT}/${ATTACHMENTS_SEGMENT}/${ASSIGNMENT_ID}/${OBJECT_ID}-Brief_Report.PDF`,
    )
    expect(path.startsWith(`${ASSIGNMENTS_ROOT}/`)).toBe(true)
    expect(parseAssignmentStoragePath(path)?.kind).toBe("attachment")
  })

  it("builds canonical submission paths including studentId segment", () => {
    const path = buildSubmissionFilePath({
      submissionId: SUBMISSION_ID,
      studentId: STUDENT_ID,
      originalFilename: "../../evil.pdf",
      objectId: OBJECT_ID,
    })
    expect(path).toBe(
      `${ASSIGNMENTS_ROOT}/${SUBMISSIONS_SEGMENT}/${SUBMISSION_ID}/${STUDENT_ID}/${OBJECT_ID}-evil.pdf`,
    )
    expect(parseAssignmentStoragePath(path)).toEqual({
      kind: "submission",
      submissionId: SUBMISSION_ID,
      studentId: STUDENT_ID,
      objectFilename: `${OBJECT_ID}-evil.pdf`,
    })
  })

  it("rejects arbitrary client-provided paths", () => {
    expect(parseAssignmentStoragePath("other/secret.pdf")).toBeNull()
    expect(parseAssignmentStoragePath("assignments/../etc/passwd")).toBeNull()
    expect(parseAssignmentStoragePath("/assignments/attachments/x/y")).toBeNull()
    expect(parseAssignmentStoragePath(`assignments/attachments/not-a-uuid/file.pdf`)).toBeNull()
    expect(() => assertCanonicalStoragePath("client/forged/path.pdf")).toThrow(
      /non-canonical|Invalid/i,
    )
  })

  it("rejects malformed UUID path segments (deny safely at parse layer)", () => {
    expect(
      parseAssignmentStoragePath(
        "assignments/attachments/not-a-real-uuid/c3000000-0000-4000-8000-000000000099-a.pdf",
      ),
    ).toBeNull()
    expect(
      parseAssignmentStoragePath(
        `assignments/submissions/${SUBMISSION_ID}/not-a-uuid/c3000000-0000-4000-8000-000000000099-a.pdf`,
      ),
    ).toBeNull()
  })

  it("keeps distinct student IDs in submission paths (cross-student mismatch detectable)", () => {
    const otherStudent = "a1000000-0000-4000-8000-000000000002"
    const path = buildSubmissionFilePath({
      submissionId: SUBMISSION_ID,
      studentId: otherStudent,
      originalFilename: "a.pdf",
      objectId: OBJECT_ID,
    })
    const parsed = parseAssignmentStoragePath(path)
    expect(parsed?.kind).toBe("submission")
    if (parsed?.kind === "submission") {
      expect(parsed.studentId).toBe(otherStudent)
      expect(parsed.studentId).not.toBe(STUDENT_ID)
    }
  })

  it("sanitizes filenames without path segments", () => {
    expect(sanitizeStorageFilename("a/b\\c hello!.pdf")).toBe("c_hello_.pdf")
  })

  it("documents the private bucket id constant", () => {
    expect(PPC_STORAGE_BUCKET).toBe("ppc-storage")
  })
})
