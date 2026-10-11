import type { Accent, PublishStatus } from './common'

export type CourseStatus = 'Active' | 'Draft' | 'Archived'

/** Course as managed in the admin catalog. */
export interface Course {
  code: string
  name: string
  programId: string
  /** Empty string when unassigned. */
  instructorId: string
  /** Empty for short-course modules that are not year-based. */
  academicYearId: string
  semesterId: string
  /** Display label such as "Year 1 — Semester 1" or "Module 1". */
  placement: string
  department: string
  students: number
  lessons: number
  assignments: number
  liveClasses: number
  progress: number
  status: CourseStatus
}

/** Course as seen by the instructor who teaches it. */
export interface TeachingCourse {
  code: string
  name: string
  programId: string
  academicYearId: string
  semesterId: string
  placement: string
  students: number
  lessons: number
  assignments: number
  completion: number
  status: 'Active' | 'Draft' | 'Completed'
  updated: string
  accent: Accent
}

export type LessonType = 'Video' | 'PDF' | 'Written Lesson' | 'Quiz' | 'Assignment'

export interface Lesson {
  id: string
  title: string
  type: LessonType
  duration: string
  status: PublishStatus
  updated: string
}

export interface CourseModule {
  id: string
  courseCode: string
  number: number
  title: string
  lessons: Lesson[]
}

/** Compact preview shown on the admin course details page. */
export interface ContentPreviewModule {
  id: string
  name: string
  lessons: { id: string; name: string; status: PublishStatus }[]
}

/** One student's progress in one course. */
export interface CourseProgress {
  courseCode: string
  progress: number
  lessons: string
  assignments: string
  activity: string
  assessment: string
}
