export type InstructorStatus = 'Active' | 'Pending' | 'Suspended'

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
  code: string
  name: string
  program: string
  semester: string
  students: number
  status: 'Active' | 'Draft'
}
