import type { AssignedCourse, Instructor, InstructorProfile } from '@/types'

export const instructors: Instructor[] = [
  {
    id: 'INS-2026-001',
    name: 'Ahmed Mohamed',
    email: 'ahmed@example.com',
    phone: '+254 712 345 678',
    city: 'Nairobi, Kenya',
    department: 'Computer Science',
    title: 'Senior Instructor',
    specialization: 'Software Engineering & Programming',
    experience: 12,
    courses: 3,
    students: 86,
    status: 'Active',
  },
  {
    id: 'INS-2026-014',
    name: 'Leah Kamau',
    email: 'leah@example.com',
    phone: '+254 723 456 789',
    city: 'Nairobi, Kenya',
    department: 'Business',
    title: 'Lecturer',
    specialization: 'Business Administration',
    experience: 8,
    courses: 4,
    students: 124,
    status: 'Active',
  },
  {
    id: 'INS-2026-022',
    name: 'David Ochieng',
    email: 'david@example.com',
    phone: '+254 734 567 890',
    city: 'Kisumu, Kenya',
    department: 'Accounting',
    title: 'Instructor',
    specialization: 'Financial Accounting',
    experience: 5,
    courses: 2,
    students: 48,
    status: 'Pending',
  },
  {
    id: 'INS-2026-031',
    name: 'Grace Njeri',
    email: 'grace@example.com',
    phone: '+254 745 678 901',
    city: 'Nairobi, Kenya',
    department: 'Languages',
    title: 'Instructor',
    specialization: 'Academic English',
    experience: 6,
    courses: 0,
    students: 0,
    status: 'Suspended',
  },
]

/** Courses shown as assigned on the admin instructor details page. */
export const instructorAssignedCourses: AssignedCourse[] = [
  {
    courseCode: 'CS101',
    programId: 'BCS',
    placement: 'Year 1 — Semester 1',
    students: 32,
    status: 'Active',
  },
  {
    courseCode: 'CS204',
    programId: 'BCS',
    placement: 'Year 2 — Semester 1',
    students: 28,
    status: 'Active',
  },
  {
    courseCode: 'CS305',
    programId: 'BCS',
    placement: 'Year 3 — Semester 2',
    students: 26,
    status: 'Active',
  },
]

/** The signed-in instructor in the instructor portal. */
export const currentInstructor: InstructorProfile = {
  id: 'INS-2026-001',
  name: 'Dr. Ahmed Mohamed',
  firstName: 'Ahmed',
  initials: 'AM',
  email: 'ahmed.mohamed@ppc.ac.ke',
  phone: '+254 712 345 678',
  dateOfBirth: '1988-03-14',
  location: 'Nairobi, Kenya',
  title: 'Senior Instructor',
  department: 'School of Computing & Technology',
  specialization: 'Software Engineering & Programming',
  experience: 12,
  bio: 'Passionate educator helping students build practical programming skills and confidence through applied learning.',
  lastLogin: '29 Sep 2026, 8:42 AM',
}

export function getInstructor(id: string) {
  return instructors.find((instructor) => instructor.id === id)
}

export function getInstructorByName(name: string) {
  const normalized = name.replace(/^Dr\.\s*/, '')
  return instructors.find((instructor) => instructor.name === name || instructor.name === normalized)
}

export function getInstructorName(id: string) {
  const instructor = getInstructor(id)
  return instructor ? instructor.name : 'Unassigned'
}

export function getInstructorDisplayName(id: string) {
  const instructor = getInstructor(id)
  if (!instructor) return 'Unassigned'
  return instructor.title.includes('Senior') || instructor.title.includes('Lecturer')
    ? `Dr. ${instructor.name}`
    : instructor.name
}
