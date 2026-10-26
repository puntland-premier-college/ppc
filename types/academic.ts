import type { Accent, PublishStatus } from './common'

export type ProgramType = 'Bachelor Degree' | 'Diploma' | 'Short Course'

/** Short form used on student and enrollment records. */
export type ProgramCategory = 'Bachelor' | 'Diploma' | 'Short Course'

export type ProgramStatus = 'Active' | 'Draft' | 'Archived'

export interface Program {
  code: string
  name: string
  type: ProgramType
  /** Not stored on public.programs; UI shows "—" until a department model exists. */
  department: string
  duration: string
  students: number
  /** Courses for degree programs, modules for short courses. */
  units: number
  status: ProgramStatus
  /** Optional catalog description from public.programs.description. */
  description?: string
}

/** A course slot inside a program's academic structure. */
export interface StructureCourse {
  courseCode: string
  instructorId: string
  credits: number
}

export interface Semester {
  id: string
  name: string
  courses: StructureCourse[]
}

export interface AcademicYear {
  id: string
  name: string
  semesters: Semester[]
}

export interface ShortCourseModule {
  id: string
  name: string
  lessons: number
  status: PublishStatus
}

export interface PublicProgram {
  slug: string
  title: string
  type: ProgramType
  duration: string
  description: string
  accent: Accent
  headline: string
  overview: string
  stats: { value: string; label: string }[]
  previewLabel: string
  previewCourses: string[]
}
