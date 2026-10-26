/** Live signed-in instructor profile for the instructor portal. */
export interface InstructorPortalProfile {
  userId: string
  /** instructor_profiles.instructor_number */
  id: string
  name: string
  initials: string
  email: string
  phone: string
  /** ISO date YYYY-MM-DD or empty. */
  dateOfBirth: string
  city: string
  country: string
  /** Display "City, Country". */
  location: string
  specialization: string
  bio: string
  statusLabel: string
  /** Teaching stats from assigned offerings (institution-managed). */
  assignedCourses: number
  activeCourses: number
  totalStudents: number
}
