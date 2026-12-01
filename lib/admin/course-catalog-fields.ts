/**
 * Catalog field helpers for admin course create/update.
 */

export type CourseLevel = "year_1" | "year_2" | "year_3" | "year_4"
export type CourseType = "core" | "elective"

export const COURSE_LEVEL_OPTIONS: Array<{ value: CourseLevel; label: string }> = [
  { value: "year_1", label: "Year 1" },
  { value: "year_2", label: "Year 2" },
  { value: "year_3", label: "Year 3" },
  { value: "year_4", label: "Year 4" },
]

export const COURSE_TYPE_OPTIONS: Array<{ value: CourseType; label: string }> = [
  { value: "core", label: "Core" },
  { value: "elective", label: "Elective" },
]

export const COURSE_LANGUAGE_OPTIONS = [
  "English",
  "Somali",
  "Arabic",
  "Other",
] as const

export function mapCourseLevelLabel(db: string | null | undefined): string {
  switch (db) {
    case "year_1":
      return "Year 1"
    case "year_2":
      return "Year 2"
    case "year_3":
      return "Year 3"
    case "year_4":
      return "Year 4"
    default:
      return "—"
  }
}

export function mapCourseTypeLabel(db: string | null | undefined): string {
  switch (db) {
    case "core":
      return "Core"
    case "elective":
      return "Elective"
    default:
      return "—"
  }
}

export function toDbCourseLevel(ui: string): CourseLevel | null | undefined {
  const n = ui.trim().toLowerCase().replace(/\s+/g, "_")
  if (!n) return null
  if (n === "year_1" || n === "1" || n === "year1") return "year_1"
  if (n === "year_2" || n === "2" || n === "year2") return "year_2"
  if (n === "year_3" || n === "3" || n === "year3") return "year_3"
  if (n === "year_4" || n === "4" || n === "year4") return "year_4"
  return undefined
}

export function toDbCourseType(ui: string): CourseType | null | undefined {
  const n = ui.trim().toLowerCase()
  if (!n) return null
  if (n === "core") return "core"
  if (n === "elective") return "elective"
  return undefined
}
