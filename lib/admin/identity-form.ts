/**
 * Client-safe FormData builders for admin identity edit / status shortcuts.
 * Keeps the reviewed update Server Actions as the only write path.
 */

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: "", lastName: "" }
  if (parts.length === 1) return { firstName: parts[0], lastName: "" }
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") }
}

/** Build FormData for updateStudentIdentity (edit form or status shortcut). */
export function buildStudentIdentityFormData(input: {
  studentNumber: string
  fullName: string
  phone?: string
  location?: string
  dateOfBirth?: string
  accountStatus: string
}): FormData {
  const { firstName, lastName } = splitName(input.fullName)
  const fd = new FormData()
  fd.set("studentNumber", input.studentNumber)
  fd.set("firstName", firstName)
  fd.set("lastName", lastName)
  fd.set("phone", input.phone ?? "")
  fd.set("cityCountry", input.location ?? "")
  fd.set("dateOfBirth", input.dateOfBirth ?? "")
  fd.set("accountStatus", input.accountStatus)
  return fd
}

/** Build FormData for updateInstructorIdentity (edit form or status shortcut). */
export function buildInstructorIdentityFormData(input: {
  instructorNumber: string
  fullName: string
  phone?: string
  city?: string
  dateOfBirth?: string
  specialization?: string
  bio?: string
  accountStatus: string
}): FormData {
  const { firstName, lastName } = splitName(input.fullName)
  const fd = new FormData()
  fd.set("instructorNumber", input.instructorNumber)
  fd.set("firstName", firstName)
  fd.set("lastName", lastName)
  fd.set("phone", input.phone ?? "")
  fd.set("cityCountry", input.city ?? "")
  fd.set("dateOfBirth", input.dateOfBirth ?? "")
  fd.set("specialization", input.specialization ?? "")
  fd.set("bio", input.bio ?? "")
  fd.set("accountStatus", input.accountStatus)
  return fd
}
