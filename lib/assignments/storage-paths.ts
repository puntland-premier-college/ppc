/**
 * Canonical Assignment V1 object paths inside private bucket ppc-storage.
 *
 * assignments/attachments/{assignmentId}/{uuid}-{safeFilename}
 * assignments/submissions/{submissionId}/{studentId}/{uuid}-{safeFilename}
 * assignments/feedback/{submissionId}/{uuid}-{safeFilename}
 */

import { randomUUID } from "node:crypto"

import {
  ASSIGNMENTS_ROOT,
  ATTACHMENTS_SEGMENT,
  FEEDBACK_SEGMENT,
  SUBMISSIONS_SEGMENT,
} from "@/lib/assignments/storage-config"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_RE.test(value)
}

/** Strip path traversal and limit length for the filename segment. */
export function sanitizeStorageFilename(originalName: string): string {
  const base = originalName.split(/[/\\]/).pop()?.trim() || "file"
  const cleaned = base
    .replace(/[^\w.\-()+]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120)
  return cleaned.length > 0 ? cleaned : "file"
}

export function buildAssignmentAttachmentPath(input: {
  assignmentId: string
  originalFilename: string
  objectId?: string
}): string {
  if (!isUuid(input.assignmentId)) {
    throw new Error("assignmentId must be a UUID")
  }
  const objectId = input.objectId ?? randomUUID()
  if (!isUuid(objectId)) {
    throw new Error("objectId must be a UUID")
  }
  const safe = sanitizeStorageFilename(input.originalFilename)
  return `${ASSIGNMENTS_ROOT}/${ATTACHMENTS_SEGMENT}/${input.assignmentId}/${objectId}-${safe}`
}

export function buildSubmissionFilePath(input: {
  submissionId: string
  studentId: string
  originalFilename: string
  objectId?: string
}): string {
  if (!isUuid(input.submissionId)) {
    throw new Error("submissionId must be a UUID")
  }
  if (!isUuid(input.studentId)) {
    throw new Error("studentId must be a UUID")
  }
  const objectId = input.objectId ?? randomUUID()
  if (!isUuid(objectId)) {
    throw new Error("objectId must be a UUID")
  }
  const safe = sanitizeStorageFilename(input.originalFilename)
  return `${ASSIGNMENTS_ROOT}/${SUBMISSIONS_SEGMENT}/${input.submissionId}/${input.studentId}/${objectId}-${safe}`
}

/** Instructor feedback file returned on a submission. */
export function buildFeedbackFilePath(input: {
  submissionId: string
  originalFilename: string
  objectId?: string
}): string {
  if (!isUuid(input.submissionId)) {
    throw new Error("submissionId must be a UUID")
  }
  const objectId = input.objectId ?? randomUUID()
  if (!isUuid(objectId)) {
    throw new Error("objectId must be a UUID")
  }
  const safe = sanitizeStorageFilename(input.originalFilename)
  return `${ASSIGNMENTS_ROOT}/${FEEDBACK_SEGMENT}/${input.submissionId}/${objectId}-${safe}`
}

export type ParsedFeedbackPath = {
  kind: "feedback"
  submissionId: string
  objectFilename: string
}

export type ParsedAttachmentPath = {
  kind: "attachment"
  assignmentId: string
  objectFilename: string
}

export type ParsedSubmissionPath = {
  kind: "submission"
  submissionId: string
  studentId: string
  objectFilename: string
}

export type ParsedAssignmentStoragePath =
  | ParsedAttachmentPath
  | ParsedSubmissionPath
  | ParsedFeedbackPath

/**
 * Parse and validate a server-owned object path. Rejects arbitrary / traversal paths.
 */
export function parseAssignmentStoragePath(
  storagePath: string,
): ParsedAssignmentStoragePath | null {
  if (!storagePath || storagePath.includes("..") || storagePath.startsWith("/")) {
    return null
  }
  const parts = storagePath.split("/")
  if (parts[0] !== ASSIGNMENTS_ROOT) return null

  if (parts[1] === ATTACHMENTS_SEGMENT && parts.length === 4) {
    const assignmentId = parts[2]
    const objectFilename = parts[3]
    if (!isUuid(assignmentId) || !objectFilename || objectFilename.includes("/")) {
      return null
    }
    return { kind: "attachment", assignmentId, objectFilename }
  }

  if (parts[1] === FEEDBACK_SEGMENT && parts.length === 4) {
    const submissionId = parts[2]
    const objectFilename = parts[3]
    if (!isUuid(submissionId) || !objectFilename || objectFilename.includes("/")) {
      return null
    }
    return { kind: "feedback", submissionId, objectFilename }
  }

  if (parts[1] === SUBMISSIONS_SEGMENT && parts.length === 5) {
    const submissionId = parts[2]
    const studentId = parts[3]
    const objectFilename = parts[4]
    if (
      !isUuid(submissionId) ||
      !isUuid(studentId) ||
      !objectFilename ||
      objectFilename.includes("/")
    ) {
      return null
    }
    return { kind: "submission", submissionId, studentId, objectFilename }
  }

  return null
}

/** Reject client-supplied paths that are not exactly our canonical layout. */
export function assertCanonicalStoragePath(storagePath: string): void {
  if (!parseAssignmentStoragePath(storagePath)) {
    throw new Error("Invalid or non-canonical storage path")
  }
}
