import type { Accent, PublishStatus } from './common'

export type CourseStatus = 'Active' | 'Draft' | 'Archived'

/** Course as managed in the admin catalog. */
export interface Course {
  code: string
  name: string
  program: string
  semester: string
  instructor: string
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
  program: string
  semester: string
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
  title: string
  type: LessonType
  duration: string
  status: PublishStatus
  updated: string
}

export interface CourseModule {
  number: number
  title: string
  lessons: Lesson[]
}

export interface ContentPreviewModule {
  name: string
  lessons: { name: string; status: PublishStatus }[]
}

/** One student's progress in one course. */
export interface CourseProgress {
  code: string
  name: string
  progress: number
  lessons: string
  assignments: string
  activity: string
  assessment: string
}
