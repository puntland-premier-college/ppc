/**
 * Canonical course thumbnail paths inside private bucket ppc-storage.
 */

export const COURSE_THUMBNAIL_PREFIX = "courses" as const

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function sanitizeFileName(name: string): string {
  const base = name.trim().replace(/\\/g, "/").split("/").pop() ?? "thumbnail"
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "")
  return cleaned.slice(0, 80) || "thumbnail"
}

export function buildCourseThumbnailPath(
  courseId: string,
  originalFileName: string,
): string {
  const id = courseId.trim()
  if (!UUID_RE.test(id)) {
    throw new Error("Course id must be a uuid for thumbnail paths.")
  }
  const stamp = Date.now()
  return `${COURSE_THUMBNAIL_PREFIX}/${id}/thumbnail/${stamp}-${sanitizeFileName(originalFileName)}`
}

export function assertCourseThumbnailPath(path: string): void {
  const parts = path.split("/")
  if (
    parts.length < 4 ||
    parts[0] !== COURSE_THUMBNAIL_PREFIX ||
    !UUID_RE.test(parts[1] ?? "") ||
    parts[2] !== "thumbnail"
  ) {
    throw new Error("Invalid course thumbnail storage path.")
  }
}
