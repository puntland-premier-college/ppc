import type { Accent } from './common'

export interface LiveClass {
  id: string
  title: string
  course: string
  date: string
  time: string
  students: number
  status: 'Upcoming' | 'Live' | 'Completed' | 'Cancelled'
  meet: string
}

export interface AttendanceRecord {
  studentId: string
  name: string
  status: 'Attended' | 'Not attended' | 'Pending'
}

/** Upcoming class shown on the instructor dashboard. */
export interface ScheduledClass {
  liveClassId: string
  course: string
  title: string
  date: string
  students: number
  action: string
}

export interface CalendarEvent {
  title: string
  date: string
  day: number
  time: string
  type: 'Live Class' | 'Quiz' | 'Assignment' | 'Exam'
  course: string
  accent: Accent
  action: string
}
