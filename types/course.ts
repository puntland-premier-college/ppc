import type { Accent, PublishStatus } from './common'

export type CourseStatus = 'Active' | 'Inactive' | 'Archived' | 'Draft'

/** Course as managed in the admin catalog. */
export interface Course {
  /** public.courses.id (uuid). */
  id: string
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
  /** Display-only department label when resolved via curriculum/offering. */
  department: string
  students: number
  lessons: number
  assignments: number
  liveClasses: number
  progress: number
  status: CourseStatus
  /** Full catalog description from public.courses.description. */
  description?: string
  /** Short blurb from public.courses.short_description. */
  shortDescription?: string
  /** Optional credits from public.courses.credits. */
  credits?: number | null
  /** Catalog level year_1..year_4. */
  level?: string | null
  /** Catalog type core|elective. */
  courseType?: string | null
  /** Language of instruction. */
  language?: string | null
  /** Planned duration in weeks. */
  durationWeeks?: number | null
  /** Stored object path in ppc-storage. */
  thumbnailPath?: string | null
  /** Ephemeral signed URL for admin display. */
  thumbnailUrl?: string | null
  /** Curriculum program uuid when linked via program_courses. */
  curriculumProgramId?: string
  /** Curriculum Required flag from program_courses.is_required. */
  curriculumRequired?: boolean | null
  /** Resolved program name for admin list/detail (from offering → semester → year). */
  programName?: string
  /** Program type label used for list filters (Bachelor Degree / Diploma / Short Course). */
  programType?: string
  /** Resolved instructor display name when an offering exists. */
  instructorName?: string
  /** instructor_profiles.user_id for offering assignment (not the INS- number). */
  instructorUserId?: string
  /** Primary course_offerings.id when present. */
  offeringId?: string
}

/** Course as seen by the instructor who teaches it. */
export interface TeachingCourse {
  /** public.courses.id (uuid). */
  id: string
  code: string
  name: string
  programId: string
  /** Catalog program display name when available. */
  programName?: string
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
  /** Optional catalog description. */
  description?: string
  /** Primary offering id when present. */
  offeringId?: string
}

/** DB lesson_type values on public.lessons. */
export type DbLessonType = 'video' | 'pdf' | 'written' | 'mixed'

/** DB material_type values on public.lesson_materials. */
export type DbMaterialType =
  | 'video'
  | 'pdf'
  | 'document'
  | 'file'
  | 'external_link'
  | 'text'

/** Live lesson material row for admin/instructor content editors. */
export interface LearningMaterial {
  id: string
  lessonId: string
  title: string
  materialType: DbMaterialType
  fileUrl: string | null
  /** Short-lived signed link when fileUrl is an uploaded file ("storage:learning/..."). */
  fileSignedUrl?: string | null
  externalUrl: string | null
  content: string | null
  sortOrder: number
  isRequired: boolean
  updatedAt: string
}

/** Live lesson row for admin/instructor content editors. */
export interface LearningLesson {
  id: string
  moduleId: string
  title: string
  lessonType: DbLessonType
  description: string | null
  sortOrder: number
  isPublished: boolean
  updatedAt: string
  materials: LearningMaterial[]
}

/** Live module row for admin/instructor content editors. */
export interface LearningModule {
  id: string
  courseId: string
  title: string
  description: string | null
  sortOrder: number
  updatedAt: string
  lessons: LearningLesson[]
}

/** Legacy mock lesson type labels (instructor mock UI). */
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
