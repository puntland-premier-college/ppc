import { programStructure } from './programs'
import type { Enrollment } from '@/types'

export const enrollments: Enrollment[] = [
  {
    id: 'ENR-2026-001',
    student: 'Ahmed Mohamed',
    studentId: 'PPG-2026-001',
    email: 'ahmed@example.com',
    program: 'Bachelor of Computer Science',
    type: 'Bachelor',
    year: 'Year 1',
    semester: 'Semester 1',
    date: '10 Sep 2026',
    status: 'Active',
  },
  {
    id: 'ENR-2026-024',
    student: 'Mary Wanjiku',
    studentId: 'PPG-2026-024',
    email: 'mary@example.com',
    program: 'Bachelor of Business Administration',
    type: 'Bachelor',
    year: 'Year 1',
    semester: 'Semester 1',
    date: '10 Sep 2026',
    status: 'Pending',
  },
  {
    id: 'ENR-2026-031',
    student: 'Brian Otieno',
    studentId: 'PPG-2026-031',
    email: 'brian@example.com',
    program: 'Bachelor of Computer Science',
    type: 'Bachelor',
    year: 'Year 1',
    semester: 'Semester 1',
    date: '28 Sep 2026',
    status: 'Pending',
  },
  {
    id: 'ENR-2026-052',
    student: 'Kevin Mwangi',
    studentId: 'PPG-2026-052',
    email: 'kevin@example.com',
    program: 'Graphic Design Short Course',
    type: 'Short Course',
    year: '',
    semester: '',
    date: '27 Sep 2026',
    status: 'Completed',
  },
]

/** Courses for a Year 1 · Semester 1 enrollment. */
export const enrollmentCourses = programStructure[0].semesters[0].courses

export function getEnrollment(id: string) {
  return enrollments.find((enrollment) => enrollment.id === id)
}
