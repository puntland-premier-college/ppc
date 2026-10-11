import { getProgramStructure } from './programs'
import type { Enrollment } from '@/types'

export const enrollments: Enrollment[] = [
  {
    id: 'ENR-2026-001',
    studentId: 'PPC-2026-001',
    programId: 'BCS',
    academicYearId: 'BCS-Y1',
    semesterId: 'BCS-Y1-S1',
    date: '10 Sep 2026',
    status: 'Active',
    type: 'Bachelor',
  },
  {
    id: 'ENR-2026-024',
    studentId: 'PPC-2026-024',
    programId: 'BBA',
    academicYearId: 'BBA-Y1',
    semesterId: 'BBA-Y1-S1',
    date: '10 Sep 2026',
    status: 'Pending',
    type: 'Bachelor',
  },
  {
    id: 'ENR-2026-031',
    studentId: 'PPC-2026-031',
    programId: 'BCS',
    academicYearId: 'BCS-Y1',
    semesterId: 'BCS-Y1-S1',
    date: '28 Sep 2026',
    status: 'Pending',
    type: 'Bachelor',
  },
  {
    id: 'ENR-2026-052',
    studentId: 'PPC-2026-052',
    programId: 'GDS',
    academicYearId: '',
    semesterId: '',
    date: '27 Sep 2026',
    status: 'Completed',
    type: 'Short Course',
  },
  {
    id: 'ENR-2026-148',
    studentId: 'PPC-2026-148',
    programId: 'BBA',
    academicYearId: 'BBA-Y1',
    semesterId: 'BBA-Y1-S1',
    date: '01 Sep 2026',
    status: 'Active',
    type: 'Bachelor',
  },
]

export function getEnrollment(id: string) {
  return enrollments.find((enrollment) => enrollment.id === id)
}

/** Courses attached to an enrollment via its semester (or empty for short courses). */
export function getEnrollmentCourses(enrollment: Enrollment) {
  if (!enrollment.semesterId) return []
  for (const year of getProgramStructure(enrollment.programId)) {
    const semester = year.semesters.find((item) => item.id === enrollment.semesterId)
    if (semester) return semester.courses
  }
  return []
}
