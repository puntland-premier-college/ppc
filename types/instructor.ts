export type InstructorStatus = 'Active' | 'Pending' | 'Suspended' | 'Archived'

export interface Instructor {
  id: string
  name: string
  email: string
  phone: string
  city: string
  department: string
  title: string
  specialization: string
  experience: number
  courses: number
  students: number
  status: InstructorStatus
  /** Present when loaded from identity tables (admin). */
  bio?: string
  /** Present when loaded from identity tables (admin). ISO date or empty. */
  dateOfBirth?: string
}

/** The signed-in instructor shown in the instructor portal. */
export interface InstructorProfile {
  id: string
  name: string
  firstName: string
  initials: string
  email: string
  phone: string
  dateOfBirth: string
  location: string
  title: string
  department: string
  specialization: string
  experience: number
  bio: string
  lastLogin: string
}

export interface AssignedCourse {
  courseCode: string
  programId: string
  placement: string
  students: number
  status: 'Active' | 'Draft'
}
