import type { Assignment, CourseResult, Exam, ExamResult, PendingGrading, Submission } from '@/types'

export const assignments: Assignment[] = [
  {
    id: 'ASG-2026-001',
    title: 'Business Case Analysis',
    courseCode: 'BUS102',
    students: 32,
    due: '30 Sep 2026',
    submitted: 24,
    graded: 18,
    status: 'Published',
  },
  {
    id: 'ASG-2026-002',
    title: 'Assignment 2 — Coding Logic',
    courseCode: 'CS101',
    students: 42,
    due: '2 Oct 2026',
    submitted: 31,
    graded: 20,
    status: 'Published',
  },
  {
    id: 'ASG-2026-003',
    title: 'Marketing Campaign Proposal',
    courseCode: 'MKT201',
    students: 46,
    due: '4 Oct 2026',
    submitted: 0,
    graded: 0,
    status: 'Draft',
  },
  {
    id: 'ASG-2026-004',
    title: 'Financial Statements Quiz',
    courseCode: 'ACC101',
    students: 58,
    due: '28 Sep 2026',
    submitted: 54,
    graded: 46,
    status: 'Closed',
  },
]

export const submissions: Submission[] = [
  {
    assignmentId: 'ASG-2026-001',
    studentId: 'PPC-2026-024',
    date: '29 Sep 2026, 10:42 AM',
    status: 'Submitted',
    score: '—',
  },
  {
    assignmentId: 'ASG-2026-001',
    studentId: 'PPC-2026-031',
    date: '29 Sep 2026, 9:15 AM',
    status: 'Graded',
    score: '84 / 100',
  },
  {
    assignmentId: 'ASG-2026-001',
    studentId: 'PPC-2026-044',
    date: '30 Sep 2026, 8:06 AM',
    status: 'Late',
    score: '—',
  },
  {
    assignmentId: 'ASG-2026-001',
    studentId: 'PPC-2026-052',
    date: '—',
    status: 'Not Submitted',
    score: '—',
  },
]

export const pendingGrading: PendingGrading[] = [
  {
    assignmentId: 'ASG-2026-002',
    courseCode: 'CS101',
    activity: 'Assignment 2 — Coding logic',
    pending: 12,
    due: 'Due today',
  },
  {
    assignmentId: 'ASG-2026-004',
    courseCode: 'ACC101',
    activity: 'Quiz 1 — Principles of accounting',
    pending: 8,
    due: 'Due tomorrow',
  },
  {
    assignmentId: 'ASG-2026-003',
    courseCode: 'MKT201',
    activity: 'Case study submissions',
    pending: 5,
    due: 'Due 4 Oct',
  },
]

export const exams: Exam[] = [
  {
    id: 'EXM-2026-001',
    title: 'Midterm Examination',
    courseCode: 'CS101',
    programId: 'BCS',
    academicYearId: 'BCS-Y1',
    semesterId: 'BCS-Y1-S1',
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
    courseCode: 'BUS102',
    programId: 'BBA',
    academicYearId: 'BBA-Y1',
    semesterId: 'BBA-Y1-S1',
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
    courseCode: 'ACC101',
    programId: 'DBA',
    academicYearId: 'DBA-Y1',
    semesterId: 'DBA-Y1-S1',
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
    courseCode: 'CS201',
    programId: 'BCS',
    academicYearId: 'BCS-Y1',
    semesterId: 'BCS-Y1-S2',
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
    examId: 'EXM-2026-001',
    studentId: 'PPC-2026-001',
    score: '82 / 100',
    grade: 'A',
    status: 'Published',
    remarks: 'Strong understanding of core concepts.',
  },
  {
    examId: 'EXM-2026-001',
    studentId: 'PPC-2026-024',
    score: '76 / 100',
    grade: 'B+',
    status: 'Graded',
    remarks: 'Good work. Review loops before the final.',
  },
  {
    examId: 'EXM-2026-001',
    studentId: 'PPC-2026-031',
    score: '—',
    grade: '—',
    status: 'Pending',
    remarks: '',
  },
]

/** Academic record of the signed-in student. */
export const courseResults: CourseResult[] = [
  { courseCode: 'BBA101', period: 'Semester 1 · 2026', grade: 'A', score: '86%', status: 'Passed' },
  { courseCode: 'BUS102', period: 'Semester 1 · 2026', grade: 'B+', score: '78%', status: 'Passed' },
  { courseCode: 'MKT201', period: 'Semester 1 · 2026', grade: '—', score: '—', status: 'In Progress' },
  { courseCode: 'BBA104', period: 'Semester 2 · 2026', grade: '—', score: '—', status: 'Pending' },
  { courseCode: 'PM201', period: 'Short Course · 2026', grade: 'A-', score: '82%', status: 'Passed' },
]

export function getAssignment(id: string) {
  return assignments.find((assignment) => assignment.id === id)
}

export function getExam(id: string) {
  return exams.find((exam) => exam.id === id)
}

export function getSubmissionsForAssignment(assignmentId: string) {
  return submissions.filter((submission) => submission.assignmentId === assignmentId)
}

export function getExamResultsForExam(examId: string) {
  return examResults.filter((result) => result.examId === examId)
}
