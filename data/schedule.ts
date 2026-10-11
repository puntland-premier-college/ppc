import type { AttendanceRecord, CalendarEvent, LiveClass, ScheduledClass } from '@/types'

export const liveClasses: LiveClass[] = [
  {
    id: 'LIV-2026-001',
    title: 'Introduction to Variables',
    courseCode: 'CS101',
    instructorId: 'INS-2026-001',
    date: '29 Sep 2026',
    time: '10:00 AM — 11:00 AM',
    students: 32,
    status: 'Upcoming',
    meet: 'https://meet.google.com/ppc-cs101-vars',
  },
  {
    id: 'LIV-2026-002',
    title: 'Reading Financial Statements',
    courseCode: 'ACC101',
    instructorId: 'INS-2026-022',
    date: '30 Sep 2026',
    time: '2:00 PM — 3:00 PM',
    students: 58,
    status: 'Upcoming',
    meet: 'https://meet.google.com/ppc-acc101-fin',
  },
  {
    id: 'LIV-2026-003',
    title: 'Presentations & Feedback',
    courseCode: 'BUS102',
    instructorId: 'INS-2026-014',
    date: '2 Oct 2026',
    time: '11:00 AM — 12:00 PM',
    students: 51,
    status: 'Upcoming',
    meet: 'https://meet.google.com/ppc-bus102-talk',
  },
  {
    id: 'LIV-2026-004',
    title: 'Marketing Strategy Workshop',
    courseCode: 'MKT201',
    instructorId: 'INS-2026-014',
    date: '24 Sep 2026',
    time: '9:00 AM — 10:00 AM',
    students: 46,
    status: 'Completed',
    meet: 'https://meet.google.com/ppc-mkt201-strategy',
  },
]

export const attendanceRecords: AttendanceRecord[] = [
  { liveClassId: 'LIV-2026-001', studentId: 'PPC-2026-024', status: 'Attended' },
  { liveClassId: 'LIV-2026-001', studentId: 'PPC-2026-031', status: 'Attended' },
  { liveClassId: 'LIV-2026-001', studentId: 'PPC-2026-044', status: 'Not attended' },
  { liveClassId: 'LIV-2026-001', studentId: 'PPC-2026-052', status: 'Pending' },
]

/** Upcoming classes on the instructor dashboard. */
export const instructorUpcomingClasses: ScheduledClass[] = [
  {
    liveClassId: 'LIV-2026-001',
    courseCode: 'CS101',
    title: 'Object-Oriented Programming',
    date: 'Today · 10:00 AM',
    students: 42,
    action: 'Join class',
  },
  {
    liveClassId: 'LIV-2026-002',
    courseCode: 'ACC101',
    title: 'Reading Financial Statements',
    date: 'Tomorrow · 2:00 PM',
    students: 58,
    action: 'View class',
  },
  {
    liveClassId: 'LIV-2026-003',
    courseCode: 'BUS102',
    title: 'Presentations & Feedback',
    date: 'Fri, 2 Oct · 11:00 AM',
    students: 51,
    action: 'View class',
  },
]

/** Calendar of the signed-in student. */
export const calendarEvents: CalendarEvent[] = [
  {
    title: 'Live Class — Financial Accounting',
    date: '26 September 2026',
    day: 26,
    time: '10:00 AM – 11:30 AM',
    type: 'Live Class',
    label: 'Bachelor of Business Administration',
    accent: 'blue',
    action: 'Join class',
  },
  {
    title: 'Live Class — Business Communication',
    date: '29 September 2026',
    day: 29,
    time: '2:00 PM – 3:30 PM',
    type: 'Live Class',
    label: 'Bachelor of Business Administration',
    accent: 'blue',
    action: 'Set reminder',
  },
  {
    title: 'Quiz — Marketing Principles',
    date: '30 September 2026',
    day: 30,
    time: 'Due by 11:59 PM',
    type: 'Quiz',
    label: 'Bachelor of Business Administration',
    accent: 'orange',
    action: 'View quiz',
  },
  {
    title: 'Assignment Due — Business Case Analysis',
    date: '3 October 2026',
    day: 3,
    time: 'Due by 11:59 PM',
    type: 'Assignment',
    label: 'Project Management Essentials',
    accent: 'gold',
    action: 'View assignment',
  },
  {
    title: 'Exam — Introduction to Economics',
    date: '8 October 2026',
    day: 8,
    time: '9:00 AM – 11:00 AM',
    type: 'Exam',
    label: 'Bachelor of Business Administration',
    accent: 'red',
    action: 'View details',
  },
]

export function getLiveClass(id: string) {
  return liveClasses.find((liveClass) => liveClass.id === id)
}

export function getAttendanceForLiveClass(liveClassId: string) {
  return attendanceRecords.filter((record) => record.liveClassId === liveClassId)
}
