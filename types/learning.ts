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
  /** Catalog details shown on cards and the course page (null when not set). */
  shortDescription: string | null
  credits: number | null
  level: string | null
  courseType: string | null
  language: string | null
  durationWeeks: number | null
  /** Short-lived signed URL of the cover image, or null (UI draws a fallback). */
  coverUrl: string | null
  instructorName: string | null
  instructorTitle: string | null
  /** Most recent lesson activity in this course (ISO), for "continue" ordering. */
  lastActivityAt: string | null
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
  /** Published modules for the learning sidebar outline. */
  modules: LearningModule[]
  /** Flat published lesson nav (same order as previous/next). */
  lessonNav: StudentLessonNavItem[]
  /**
   * Progress keyed by lesson id. Record (not Map) so the payload is
   * serializable from Server Components into the client lesson player.
   */
  progressByLesson: Record<string, StudentLessonProgress>
}
