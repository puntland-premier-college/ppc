import type { Accent } from './common'
import type { DbLessonType, LearningLesson, LearningMaterial, LearningModule } from './course'

/** Course the signed-in student may access via course_enrollments + RLS. */
export interface StudentLearningCourse {
  courseEnrollmentId: string
  enrollmentId: string
  offeringId: string
  courseId: string
  courseCode: string
  title: string
  description: string | null
  enrollmentStatus: string
  offeringStatus: string
  programCode: string | null
  programName: string | null
  placement: string
  publishedLessonCount: number
  completedLessonCount: number
  /** Completed / published when published > 0; otherwise null. */
  progressPercent: number | null
  continueLessonId: string | null
  continueLessonTitle: string | null
  continueHref: string | null
  accent: Accent
}

export type LessonProgressStatus = 'not_started' | 'in_progress' | 'completed'

export interface StudentLessonProgress {
  lessonId: string
  status: LessonProgressStatus
  progressPercent: number
  lastAccessedAt: string | null
  completedAt: string | null
}

/** Flat ordered published lesson for prev/next navigation. */
export interface StudentLessonNavItem {
  id: string
  title: string
  moduleId: string
  moduleTitle: string
  moduleSortOrder: number
  lessonSortOrder: number
  lessonType: DbLessonType
  href: string
}

export interface StudentCourseOutline {
  course: StudentLearningCourse
  modules: LearningModule[]
  /** Published lessons only, module then lesson order. */
  lessonNav: StudentLessonNavItem[]
}

export interface StudentLessonDetail {
  course: StudentLearningCourse
  module: Pick<LearningModule, 'id' | 'title' | 'sortOrder' | 'description'>
  lesson: LearningLesson
  materials: LearningMaterial[]
  progress: StudentLessonProgress | null
  previous: StudentLessonNavItem | null
  next: StudentLessonNavItem | null
}
