/**
 * Gender options used across the platform: male or female only.
 * Values map to profiles.gender / admission_records.gender (`male` | `female`).
 */

export const STUDENT_GENDER_OPTIONS = ["Male", "Female"] as const

export type StudentGenderOption = (typeof STUDENT_GENDER_OPTIONS)[number]

export function toDbGender(
  label: string | null | undefined,
): "male" | "female" | null {
  const n = String(label ?? "")
    .trim()
    .toLowerCase()
  if (n === "male") return "male"
  if (n === "female") return "female"
  return null
}

export function fromDbGender(
  value: string | null | undefined,
): StudentGenderOption | "" {
  const n = String(value ?? "")
    .trim()
    .toLowerCase()
  if (n === "male") return "Male"
  if (n === "female") return "Female"
  return ""
}
