/**
 * Student gender options. Values map to profiles.gender /
 * admission_records.gender (`male` | `female` | `other` | `prefer_not_to_say`).
 */

export const STUDENT_GENDER_OPTIONS = ["Male", "Female"] as const

export type StudentGenderOption = (typeof STUDENT_GENDER_OPTIONS)[number]

export function toDbGender(
  label: string | null | undefined,
): "male" | "female" | "other" | "prefer_not_to_say" | null {
  const n = String(label ?? "")
    .trim()
    .toLowerCase()
  if (n === "male") return "male"
  if (n === "female") return "female"
  if (n === "other") return "other"
  if (n === "prefer not to say" || n === "prefer_not_to_say") {
    return "prefer_not_to_say"
  }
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
