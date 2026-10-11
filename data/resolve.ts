import { getCourseName } from './courses'
import { getInstructor, getInstructorDisplayName, getInstructorName } from './instructors'
import { getAcademicYear, getProgram, getSemester, getStructureCourseName } from './programs'
import { getStudent, getStudentName } from './students'
import type { Course, Enrollment, Exam, ExamResult, RosterStudent, TeachingCourse } from '@/types'

export function resolveProgramName(programId: string) {
  return getProgram(programId)?.name ?? programId
}

export function resolveCourseName(courseCode: string) {
  return getCourseName(courseCode) !== courseCode ? getCourseName(courseCode) : getStructureCourseName(courseCode)
}

export function resolveInstructorName(instructorId: string) {
  return instructorId ? getInstructorName(instructorId) : 'Unassigned'
}

export function resolveInstructorDisplayName(instructorId: string) {
  return instructorId ? getInstructorDisplayName(instructorId) : 'Unassigned'
}

export function resolveStudentName(studentId: string) {
  return getStudentName(studentId)
}

export function resolveYearName(academicYearId: string) {
  return academicYearId ? (getAcademicYear(academicYearId)?.name ?? academicYearId) : '—'
}

export function resolveSemesterName(semesterId: string) {
  return semesterId ? (getSemester(semesterId)?.name ?? semesterId) : '—'
}

export function resolveCourseProgramName(course: Pick<Course | TeachingCourse, 'programId'>) {
  return resolveProgramName(course.programId)
}

export function resolveEnrollmentStudent(enrollment: Enrollment) {
  return getStudent(enrollment.studentId)
}

export function resolveEnrollmentProgram(enrollment: Enrollment) {
  return getProgram(enrollment.programId)
}

export function resolveRosterStudent(roster: RosterStudent) {
  const student = getStudent(roster.id)
  return {
    ...roster,
    name: student?.name ?? roster.id,
    courseName: resolveCourseName(roster.courseCode),
    programName: resolveProgramName(roster.programId),
  }
}

export function resolveExamResult(result: ExamResult, exam?: Exam) {
  const student = getStudent(result.studentId)
  const relatedExam = exam
  return {
    ...result,
    studentName: student?.name ?? result.studentId,
    programName: relatedExam ? resolveProgramName(relatedExam.programId) : '—',
    courseName: relatedExam ? resolveCourseName(relatedExam.courseCode) : '—',
    examTitle: relatedExam?.title ?? result.examId,
  }
}

export function resolveInstructorRecord(instructorId: string) {
  return instructorId ? getInstructor(instructorId) : undefined
}
