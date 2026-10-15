/**
 * Add Student gender options (UI-only).
 * profiles / student_profiles have no gender column — values are not persisted.
 */

export const STUDENT_GENDER_OPTIONS = ["Male", "Female"] as const

export type StudentGenderOption = (typeof STUDENT_GENDER_OPTIONS)[number]
