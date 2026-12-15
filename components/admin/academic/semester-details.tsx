'use client'

import { ArrowRight, ArrowRightCircle, BookOpen } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { PromoteStudentsModal } from '@/components/admin/academic/promote-students-modal'
import { SemesterFormModal } from '@/components/admin/academic/semester-form-modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { AcademicYearOption, AdminSemester } from '@/lib/admin/academic'
import { courseTypeLabel, formatSemesterDates } from '@/lib/admin/curriculum-shared'
import type { SemesterOverview, SemesterProgramGroup } from '@/lib/admin/semester-overview'

export function AdminSemesterDetails({
  semester,
  years,
  semesters,
  overview,
}: {
  semester: AdminSemester
  years: AcademicYearOption[]
  semesters: AdminSemester[]
  overview: SemesterOverview | null
}) {
  const [edit, setEdit] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)
  const [promote, setPromote] = useState<SemesterProgramGroup | null>(null)
  const dates = formatSemesterDates(semester.startDate, semester.endDate)
  const totals = overview?.totals ?? { courses: 0, students: 0, offerings: 0, enrolled: 0 }

  return (
    <section className="dashboard-content program-details-page semester-details-page">
      <Link className="back-course-link" href="/admin/academics/semesters">
        ← Back to Semesters
      </Link>
      <header className="program-detail-hero">
        <div>
          <div className="eyebrow orange-text">{semester.academicYearName}</div>
          <h1>{semester.name}</h1>
          <p>
            Semester {semester.semesterNumber} · {dates || 'Dates not set'}
          </p>
          <StatusBadge status={semester.status} />
        </div>
        <div className="program-detail-actions">
          <button className="outline-button" type="button" onClick={() => setEdit(true)}>
            Edit Semester
          </button>
          <Link className="button" href={`/admin/academics/academic-years/${semester.academicYearId}`}>
            View Academic Year
          </Link>
        </div>
      </header>
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      <StatGrid
        className="student-admin-stats"
        items={[
          { label: 'Curriculum Courses', value: String(totals.courses) },
          { label: 'Students', value: String(totals.students) },
          { label: 'Courses Opened', value: `${totals.offerings} / ${totals.courses}` },
          { label: 'Course Enrollments', value: String(totals.enrolled) },
        ]}
      />

      <div className="admin-panel semester-curriculum-panel">
        <div className="eyebrow">Curriculum</div>
        <h2>Courses in Semester {semester.semesterNumber}</h2>
        <p className="panel-muted">
          Every programme&apos;s curriculum courses placed in Semester {semester.semesterNumber}. When students of a
          programme are enrolled in this semester, its courses open automatically and the students are enrolled in
          them. Change which courses belong here from Courses → View Curriculum.
        </p>

        {overview && overview.programs.length ? (
          overview.programs.map((group) => (
            <div className="semester-program-group" key={group.programId}>
              <div className="semester-program-head">
                <div>
                  <strong>{group.programName}</strong>
                  <span>
                    {group.programCode} · {group.courses.length} course{group.courses.length === 1 ? '' : 's'} ·{' '}
                    {Number.isInteger(group.credits) ? group.credits : group.credits.toFixed(1)} credits ·{' '}
                    {group.students} student{group.students === 1 ? '' : 's'} enrolled in this semester
                  </span>
                </div>
                <div className="semester-program-actions">
                  <button
                    type="button"
                    className="button semester-promote-button"
                    disabled={group.studentList.length === 0}
                    title={group.studentList.length === 0 ? 'No active students in this semester.' : undefined}
                    onClick={() => setPromote(group)}
                  >
                    <ArrowRightCircle aria-hidden /> Promote students
                  </button>
                <Link
                  className="outline-button curriculum-view-link"
                  href={`/admin/courses/programs/${encodeURIComponent(group.programCode)}`}
                >
                  View Curriculum <ArrowRight aria-hidden />
                </Link>
                </div>
              </div>
              <div className="curriculum-table-wrap">
                <table className="curriculum-table">
                  <thead>
                    <tr>
                      <th>Course Code</th>
                      <th>Course Title</th>
                      <th className="center">Credits</th>
                      <th>Type</th>
                      <th>Instructor</th>
                      <th>Status in this semester</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.courses.map((course) => (
                      <tr key={course.courseId}>
                        <td className="code">
                          <Link className="text-link" href={`/admin/courses/${encodeURIComponent(course.code)}`}>
                            {course.code}
                          </Link>
                        </td>
                        <td>{course.title}</td>
                        <td className="center">{course.credits ?? '—'}</td>
                        <td>
                          <span className={`curriculum-type type-${course.courseType}`}>
                            {courseTypeLabel(course.courseType)}
                          </span>
                        </td>
                        <td>{course.offering?.instructorName || '—'}</td>
                        <td>
                          {course.offering ? (
                            <span className="curriculum-status status-active">
                              Open · {course.offering.enrolled} student{course.offering.enrolled === 1 ? '' : 's'}
                            </span>
                          ) : (
                            <span className="curriculum-status">Opens when students enroll</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        ) : (
          <div className="managed-student-empty">
            <BookOpen />
            <h2>No curriculum courses in Semester {semester.semesterNumber}</h2>
            <p>Place courses in Semester {semester.semesterNumber} from Courses → View Curriculum.</p>
            <Link className="button" href="/admin/courses">
              Go to Courses
            </Link>
          </div>
        )}
      </div>

      {promote ? (
        <PromoteStudentsModal
          group={promote}
          fromSemesterId={semester.id}
          fromLabel={`${semester.academicYearName} · ${semester.name}`}
          semesterOptions={overview?.semesterOptions ?? []}
          suggestedNextSemesterId={overview?.suggestedNextSemesterId ?? null}
          onClose={() => setPromote(null)}
        />
      ) : null}

      {edit ? (
        <SemesterFormModal
          semester={semester}
          years={years}
          semesters={semesters}
          onClose={() => setEdit(false)}
          onSaved={(result) => {
            setEdit(false)
            setNotice({ tone: 'success', text: result.message })
          }}
        />
      ) : null}
    </section>
  )
}
