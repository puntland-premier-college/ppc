import type { Assignment, CourseResult, Exam, ExamResult, PendingGrading, Submission } from '@/types'

export const assignments: Assignment[] = [
  {
    id: 'ASG-2026-001',
    title: 'Business Case Analysis',
    course: 'Business Communication',
    students: 32,
    due: '30 Sep 2026',
    submitted: 24,
    graded: 18,
    status: 'Published',
  },
  {
    id: 'ASG-2026-002',
    title: 'Assignment 2 — Coding Logic',
    course: 'Programming Fundamentals',
    students: 42,
    due: '2 Oct 2026',
    submitted: 31,
    graded: 20,
    status: 'Published',
  },
  {
    id: 'ASG-2026-003',
    title: 'Marketing Campaign Proposal',
    course: 'Marketing Principles',
    students: 46,
    due: '4 Oct 2026',
    submitted: 0,
    graded: 0,
    status: 'Draft',
  },
  {
    id: 'ASG-2026-004',
    title: 'Financial Statements Quiz',
    course: 'Introduction to Accounting',
    students: 58,
    due: '28 Sep 2026',
    submitted: 54,
    graded: 46,
    status: 'Closed',
  },
]

export const submissions: Submission[] = [
  { studentId: 'PPG-2026-024', name: 'Mary Wanjiku', date: '29 Sep 2026, 10:42 AM', status: 'Submitted', score: '—' },
  { studentId: 'PPG-2026-031', name: 'Brian Otieno', date: '29 Sep 2026, 9:15 AM', status: 'Graded', score: '84 / 100' },
  { studentId: 'PPG-2026-044', name: 'Amina Hassan', date: '30 Sep 2026, 8:06 AM', status: 'Late', score: '—' },
  { studentId: 'PPG-2026-052', name: 'Kevin Mwangi', date: '—', status: 'Not Submitted', score: '—' },
]

export const pendingGrading: PendingGrading[] = [
  {
    assignmentId: 'ASG-2026-002',
    course: 'Programming Fundamentals',
    activity: 'Assignment 2 — Coding logic',
    pending: 12,
    due: 'Due today',
  },
  {
    assignmentId: 'ASG-2026-004',
    course: 'Introduction to Accounting',
    activity: 'Quiz 1 — Principles of accounting',
    pending: 8,
    due: 'Due tomorrow',
  },
  { assignmentId: 'ASG-2026-003', course: 'Marketing Principles', activity: 'Case study submissions', pending: 5, due: 'Due 4 Oct' },
]

export const exams: Exam[] = [
  {
    id: 'EXM-2026-001',
    title: 'Midterm Examination',
    course: 'Programming Fundamentals',
    code: 'CS101',
    program: 'Bachelor of Computer Science',
    year: 'Year 1',
    semester: 'Semester 1',
    date: 'Oct 15, 2026',
    duration: '2 Hours',
    status: 'Upcoming',
    students: 32,
    submitted: 0,
    graded: 0,
  },
  {
    id: 'EXM-2026-002',
    title: 'Final Examination',
    course: 'Business Communication',
    code: 'BUS102',
    program: 'Bachelor of Business Administration',
    year: 'Year 1',
    semester: 'Semester 1',
    date: 'Nov 28, 2026',
    duration: '3 Hours',
    status: 'Upcoming',
    students: 28,
    submitted: 0,
    graded: 0,
  },
  {
    id: 'EXM-2026-003',
    title: 'Mid-Semester Assessment',
    course: 'Introduction to Accounting',
    code: 'ACC101',
    program: 'Diploma in Business Administration',
    year: 'Year 1',
    semester: 'Semester 1',
    date: 'Sep 30, 2026',
    duration: '90 Minutes',
    status: 'Ongoing',
    students: 18,
    submitted: 14,
    graded: 8,
  },
  {
    id: 'EXM-2026-004',
    title: 'End of Semester Examination',
    course: 'Data Structures',
    code: 'CS201',
    program: 'Bachelor of Computer Science',
    year: 'Year 1',
    semester: 'Semester 2',
    date: 'Aug 20, 2026',
    duration: '2 Hours',
    status: 'Completed',
    students: 26,
    submitted: 26,
    graded: 24,
  },
]

export const examResults: ExamResult[] = [
  {
    studentId: 'PPG-2026-001',
    student: 'Ahmed Mohamed',
    program: 'Bachelor of Computer Science',
    course: 'Programming Fundamentals',
    exam: 'Midterm Examination',
    score: '82 / 100',
    grade: 'A',
    status: 'Published',
  },
  {
    studentId: 'PPG-2026-024',
    student: 'Mary Wanjiku',
    program: 'Bachelor of Business Administration',
    course: 'Programming Fundamentals',
    exam: 'Midterm Examination',
    score: '76 / 100',
    grade: 'B+',
    status: 'Graded',
  },
  {
    studentId: 'PPG-2026-031',
    student: 'Brian Otieno',
    program: 'Bachelor of Computer Science',
    course: 'Programming Fundamentals',
    exam: 'Midterm Examination',
    score: '—',
    grade: '—',
    status: 'Pending',
  },
]

/** Academic record of the signed-in student. */
export const courseResults: CourseResult[] = [
  { code: 'BBA101', name: 'Financial Accounting', period: 'Semester 1 · 2026', grade: 'A', score: '86%', status: 'Passed' },
  { code: 'BBA102', name: 'Business Communication', period: 'Semester 1 · 2026', grade: 'B+', score: '78%', status: 'Passed' },
  { code: 'BBA103', name: 'Marketing Principles', period: 'Semester 1 · 2026', grade: '—', score: '—', status: 'In Progress' },
  { code: 'BBA104', name: 'Introduction to Economics', period: 'Semester 2 · 2026', grade: '—', score: '—', status: 'Pending' },
  { code: 'PM201', name: 'Project Planning & Control', period: 'Short Course · 2026', grade: 'A-', score: '82%', status: 'Passed' },
]

export function getAssignment(id: string) {
  return assignments.find((assignment) => assignment.id === id)
}

export function getExam(id: string) {
  return exams.find((exam) => exam.id === id)
}
