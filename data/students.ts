import type { RosterStudent, Student, StudentProfile, StudentProgram } from '@/types'

export const students: Student[] = [
  {
    id: 'PPG-2026-001',
    name: 'Ahmed Mohamed',
    email: 'ahmed@example.com',
    phone: '+254 712 345 678',
    program: 'Bachelor of Computer Science',
    type: 'Bachelor',
    enrollment: 'Enrolled',
    date: '10 Sep 2026',
    status: 'Active',
    progress: 24,
  },
  {
    id: 'PPG-2026-024',
    name: 'Mary Wanjiku',
    email: 'mary@example.com',
    phone: '+254 723 456 789',
    program: 'Bachelor of Business Administration',
    type: 'Bachelor',
    enrollment: 'Enrolled',
    date: '10 Sep 2026',
    status: 'Active',
    progress: 38,
  },
  {
    id: 'PPG-2026-031',
    name: 'Brian Otieno',
    email: 'brian@example.com',
    phone: '+254 734 567 890',
    program: 'Bachelor of Computer Science',
    type: 'Bachelor',
    enrollment: 'Enrolled',
    date: '28 Sep 2026',
    status: 'Pending',
    progress: 12,
  },
  {
    id: 'PPG-2026-044',
    name: 'Amina Hassan',
    email: 'amina@example.com',
    phone: '+254 745 678 901',
    program: 'Diploma in Business Administration',
    type: 'Diploma',
    enrollment: 'Enrolled',
    date: '27 Sep 2026',
    status: 'Active',
    progress: 56,
  },
  {
    id: 'PPG-2026-052',
    name: 'Kevin Mwangi',
    email: 'kevin@example.com',
    phone: '+254 756 789 012',
    program: 'Graphic Design Short Course',
    type: 'Short Course',
    enrollment: 'Not Enrolled',
    date: '21 Sep 2026',
    status: 'Suspended',
    progress: 0,
  },
]

export const recentStudents = students.slice(0, 4)

/** Students enrolled in the signed-in instructor's courses. */
export const rosterStudents: RosterStudent[] = [
  {
    id: 'PPG-2026-001',
    name: 'Ahmed Mohamed',
    course: 'Programming Fundamentals',
    program: 'Bachelor of Computer Science',
    progress: 72,
    assignments: '8 / 10',
    activity: '2 days ago',
    status: 'Active',
  },
  {
    id: 'PPG-2026-024',
    name: 'Mary Wanjiku',
    course: 'Business Communication',
    program: 'Bachelor of Business Administration',
    progress: 84,
    assignments: '9 / 10',
    activity: 'Today',
    status: 'Active',
  },
  {
    id: 'PPG-2026-031',
    name: 'Brian Otieno',
    course: 'Programming Fundamentals',
    program: 'Bachelor of Computer Science',
    progress: 48,
    assignments: '5 / 10',
    activity: '8 days ago',
    status: 'Active',
  },
  {
    id: 'PPG-2026-044',
    name: 'Amina Hassan',
    course: 'Introduction to Accounting',
    program: 'Diploma in Business Administration',
    progress: 61,
    assignments: '6 / 10',
    activity: '4 days ago',
    status: 'Active',
  },
  {
    id: 'PPG-2026-052',
    name: 'Kevin Mwangi',
    course: 'Marketing Principles',
    program: 'Graphic Design Short Course',
    progress: 22,
    assignments: '2 / 10',
    activity: '21 days ago',
    status: 'Inactive',
  },
]

/** The signed-in student in the student portal. */
export const currentStudent: StudentProfile = {
  id: 'PPG-2026-148',
  name: 'Abdulqadir Mohamed',
  initials: 'AM',
  email: 'abdulqadir.mohamed@ppg.ac.ke',
  phone: '+254 712 345 678',
  dateOfBirth: '1998-04-12',
  location: 'Nairobi, Kenya',
  program: 'Bachelor of Business Administration',
  department: 'Business & Management',
  academicYear: 'Year 1 · 2026',
}

export const studentPrograms: StudentProgram[] = [
  {
    title: 'Bachelor of Business Administration',
    type: 'Bachelor Degree',
    label: 'BBA · Year 1',
    level: 'Year 1 · 2026',
    progress: 68,
    courses: 24,
    status: 'In progress',
    next: 'Business Communication',
    accent: 'navy',
  },
  {
    title: 'Project Management Essentials',
    type: 'Short Course',
    label: 'Short Course',
    level: 'Professional level',
    progress: 42,
    courses: 8,
    status: 'In progress',
    next: 'Risk & Quality Management',
    accent: 'orange',
  },
  {
    title: 'Digital Workplace Foundations',
    type: 'Short Course',
    label: 'Short Course',
    level: 'Foundation level',
    progress: 100,
    courses: 6,
    status: 'Completed',
    next: 'Certificate available',
    accent: 'gold',
  },
]

export function getStudent(id: string) {
  return students.find((student) => student.id === id)
}

export function getRosterStudent(id: string) {
  return rosterStudents.find((student) => student.id === id)
}
