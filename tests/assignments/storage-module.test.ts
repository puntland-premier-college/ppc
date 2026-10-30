/**
 * Unit tests for Assignment V1 storage module with injectable mock clients.
 * These are NOT live JWT/Storage security tests against Supabase.
 */

import { describe, expect, it, vi } from "vitest"
import { PPC_STORAGE_BUCKET } from "@/lib/assignments/storage-config"
import {
  createAssignmentFileSignedUrl,
  uploadAssignmentAttachment,
  uploadSubmissionFile,
} from "@/lib/assignments/storage"

const ASSIGNMENT_ID = "b2000000-0000-4000-8000-000000000061"
const OFFERING_ID = "b2000000-0000-4000-8000-000000000021"
const SUBMISSION_ID = "b2000000-0000-4000-8000-000000000071"
const STUDENT_A = "a1000000-0000-4000-8000-000000000001"
const STUDENT_B = "a1000000-0000-4000-8000-000000000002"
const ATTACHMENT_ID = "b2000000-0000-4000-8000-000000000091"

function pdfFile(name = "brief.pdf"): File {
  const bytes = new TextEncoder().encode("%PDF-1.4 test")
  return new File([bytes], name, { type: "application/pdf" })
}

type MockOpts = {
  userId: string | null
  assignment?: { id: string; course_offering_id: string; status: string } | null
  canManage?: boolean
  isAdmin?: boolean
  submission?: {
    id: string
    student_id: string
    status: string
    assignment_id: string
  } | null
  uploadError?: { message: string } | null
  insertError?: { message: string } | null
  insertedAttachment?: Record<string, unknown> | null
  insertedSubmissionFile?: Record<string, unknown> | null
  attachmentRow?: {
    id: string
    assignment_id: string
    storage_path: string
  } | null
  submissionFileRow?: {
    id: string
    submission_id: string
    storage_path: string
  } | null
  signedUrl?: string | null
  signedError?: { message: string } | null
}

function createMockClient(opts: MockOpts) {
  const remove = vi.fn(async () => ({ data: null, error: null }))
  const upload = vi.fn(async () => ({
    data: opts.uploadError ? null : { path: "ok" },
    error: opts.uploadError ?? null,
  }))
  const createSignedUrl = vi.fn(async () => ({
    data: opts.signedUrl ? { signedUrl: opts.signedUrl } : null,
    error: opts.signedError ?? (opts.signedUrl ? null : { message: "denied" }),
  }))

  const from = vi.fn((table: string) => {
    if (table === "assignments") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: opts.assignment === undefined ? null : opts.assignment,
              error: null,
            }),
          }),
        }),
      }
    }
    if (table === "submissions") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: opts.submission === undefined ? null : opts.submission,
              error: null,
            }),
          }),
        }),
      }
    }
    if (table === "assignment_attachments") {
      return {
        insert: () => ({
          select: () => ({
            maybeSingle: async () => ({
              data: opts.insertError ? null : opts.insertedAttachment,
              error: opts.insertError ?? null,
            }),
          }),
        }),
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: opts.attachmentRow ?? null,
              error: null,
            }),
          }),
        }),
      }
    }
    if (table === "submission_files") {
      return {
        insert: () => ({
          select: () => ({
            maybeSingle: async () => ({
              data: opts.insertError ? null : opts.insertedSubmissionFile,
              error: opts.insertError ?? null,
            }),
          }),
        }),
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: opts.submissionFileRow ?? null,
              error: null,
            }),
          }),
        }),
      }
    }
    throw new Error(`unexpected table ${table}`)
  })

  return {
    auth: {
      getClaims: async () =>
        opts.userId
          ? { data: { claims: { sub: opts.userId } }, error: null }
          : { data: { claims: null }, error: { message: "no session" } },
    },
    rpc: async (name: string) => {
      if (name === "instructor_can_manage_offering") {
        return { data: opts.canManage ?? false, error: null }
      }
      if (name === "is_admin") {
        return { data: opts.isAdmin ?? false, error: null }
      }
      return { data: null, error: { message: `unexpected rpc ${name}` } }
    },
    from,
    storage: {
      from: (bucket: string) => {
        expect(bucket).toBe(PPC_STORAGE_BUCKET)
        return { upload, remove, createSignedUrl }
      },
    },
    __mocks: { upload, remove, createSignedUrl },
  }
}

describe("Assignment V1 storage module (mocked client)", () => {
  it("rejects unauthenticated attachment upload", async () => {
    const client = createMockClient({ userId: null })
    const result = await uploadAssignmentAttachment(
      { assignmentId: ASSIGNMENT_ID, file: pdfFile(), filename: "brief.pdf" },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("unauthenticated")
  })

  it("rejects student/unauthorized instructor attachment upload", async () => {
    const client = createMockClient({
      userId: STUDENT_A,
      assignment: {
        id: ASSIGNMENT_ID,
        course_offering_id: OFFERING_ID,
        status: "published",
      },
      canManage: false,
      isAdmin: false,
    })
    const result = await uploadAssignmentAttachment(
      { assignmentId: ASSIGNMENT_ID, file: pdfFile(), filename: "brief.pdf" },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
    expect(client.__mocks.upload).not.toHaveBeenCalled()
  })

  it("rejects student uploading to another student's submission", async () => {
    const client = createMockClient({
      userId: STUDENT_A,
      submission: {
        id: SUBMISSION_ID,
        student_id: STUDENT_B,
        status: "submitted",
        assignment_id: ASSIGNMENT_ID,
      },
    })
    const result = await uploadSubmissionFile(
      { submissionId: SUBMISSION_ID, file: pdfFile(), filename: "a.pdf" },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("forbidden")
    expect(client.__mocks.upload).not.toHaveBeenCalled()
  })

  it("cleans up storage object when metadata insert fails", async () => {
    const client = createMockClient({
      userId: STUDENT_A,
      assignment: {
        id: ASSIGNMENT_ID,
        course_offering_id: OFFERING_ID,
        status: "published",
      },
      canManage: true,
      insertError: { message: "insert failed" },
    })
    const result = await uploadAssignmentAttachment(
      { assignmentId: ASSIGNMENT_ID, file: pdfFile(), filename: "brief.pdf" },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    expect(client.__mocks.upload).toHaveBeenCalled()
    expect(client.__mocks.remove).toHaveBeenCalled()
    const removeArgs = client.__mocks.remove.mock.calls[0] as unknown as [
      string[],
    ]
    const removedPath = removeArgs[0][0]
    expect(removedPath).toMatch(
      new RegExp(`^assignments/attachments/${ASSIGNMENT_ID}/`),
    )
  })

  it("rejects signed URL when metadata row is not visible (unauthorized)", async () => {
    const client = createMockClient({
      userId: STUDENT_B,
      attachmentRow: null,
    })
    const result = await createAssignmentFileSignedUrl(
      { kind: "attachment", attachmentId: ATTACHMENT_ID },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(["not_found", "forbidden"]).toContain(result.code)
    expect(client.__mocks.createSignedUrl).not.toHaveBeenCalled()
  })

  it("rejects signed URL when stored path is non-canonical", async () => {
    const client = createMockClient({
      userId: STUDENT_A,
      attachmentRow: {
        id: ATTACHMENT_ID,
        assignment_id: ASSIGNMENT_ID,
        storage_path: "forged/not-canonical.pdf",
      },
    })
    const result = await createAssignmentFileSignedUrl(
      { kind: "attachment", attachmentId: ATTACHMENT_ID },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
  })

  it("rejects signed URL when path assignmentId mismatches metadata (no metadata correspondence)", async () => {
    const otherAssignment = "b2000000-0000-4000-8000-000000000066"
    const client = createMockClient({
      userId: STUDENT_A,
      attachmentRow: {
        id: ATTACHMENT_ID,
        assignment_id: ASSIGNMENT_ID,
        storage_path: `assignments/attachments/${otherAssignment}/c3000000-0000-4000-8000-000000000099-brief.pdf`,
      },
    })
    const result = await createAssignmentFileSignedUrl(
      { kind: "attachment", attachmentId: ATTACHMENT_ID },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
    expect(client.__mocks.createSignedUrl).not.toHaveBeenCalled()
  })

  it("rejects submission signed URL when path studentId mismatches submission owner", async () => {
    const fileId = "b2000000-0000-4000-8000-000000000081"
    const client = createMockClient({
      userId: STUDENT_A,
      submission: {
        id: SUBMISSION_ID,
        student_id: STUDENT_A,
        status: "submitted",
        assignment_id: ASSIGNMENT_ID,
      },
      submissionFileRow: {
        id: fileId,
        submission_id: SUBMISSION_ID,
        storage_path: `assignments/submissions/${SUBMISSION_ID}/${STUDENT_B}/c3000000-0000-4000-8000-000000000099-a.pdf`,
      },
    })
    const result = await createAssignmentFileSignedUrl(
      { kind: "submission_file", submissionFileId: fileId },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe("validation")
    expect(client.__mocks.createSignedUrl).not.toHaveBeenCalled()
  })

  it("issues signed URL only after canonical metadata path checks", async () => {
    const storagePath = `assignments/attachments/${ASSIGNMENT_ID}/c3000000-0000-4000-8000-000000000099-brief.pdf`
    const client = createMockClient({
      userId: STUDENT_A,
      attachmentRow: {
        id: ATTACHMENT_ID,
        assignment_id: ASSIGNMENT_ID,
        storage_path: storagePath,
      },
      signedUrl: "https://example.test/signed",
    })
    const result = await createAssignmentFileSignedUrl(
      { kind: "attachment", attachmentId: ATTACHMENT_ID },
      { createSessionClient: async () => client as never },
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.signedUrl).toBe("https://example.test/signed")
      expect(result.data.expiresIn).toBe(60)
      expect(result.data.storagePath).toBe(storagePath)
    }
  })
})
