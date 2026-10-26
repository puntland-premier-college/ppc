'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { EnrollmentFormModal } from '@/components/admin/enrollments/enrollment-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { setEnrollmentStatus } from '@/lib/admin/enrollment-actions'
import type {
  EnrollmentCourseRow,
  EnrollmentFormOptions,
} from '@/lib/admin/enrollments'
import { getInitials } from '@/lib/format'
import type { Enrollment, EnrollmentStatus } from '@/types'

function yearLabel(enrollment: Enrollment): string {
  if (!enrollment.academicYearId) return 'Short Course'
  return enrollment.academicYearName || '—'
}

function semesterLabel(enrollment: Enrollment): string {
  if (!enrollment.academicYearId) return 'Modules'
  return enrollment.semesterName || '—'
}

function mapCourseStatus(status: string): string {
  switch (status) {
    case 'enrolled':
      return 'Active'
    case 'completed':
      return 'Completed'
    case 'dropped':
      return 'Dropped'
    case 'failed':
      return 'Failed'
    case 'withdrawn':
      return 'Withdrawn'
    default:
      return status
  }
}

export function AdminEnrollmentDetails({
  enrollment,
  history,
  courses,
  options,
}: {
  enrollment: Enrollment
  history: Enrollment[]
  courses: EnrollmentCourseRow[]
  options: EnrollmentFormOptions
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [editOpen, setEditOpen] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [nextStatus, setNextStatus] = useState<EnrollmentStatus>(enrollment.status)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )
  const short = enrollment.type === 'Short Course'
  const studentName = enrollment.studentName || enrollment.studentId

  function handleStatusConfirm() {
    const formData = new FormData()
    formData.set('id', enrollment.id)
    formData.set('status', nextStatus)

    startTransition(async () => {
      const result = await setEnrollmentStatus(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setStatusOpen(false)
        return
      }
      setStatusOpen(false)
      setNotice({
        tone: result.courseSync?.error ? 'error' : 'success',
        text: result.message,
      })
      router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content enrollment-details-page">
        <Link className="back-course-link" href="/admin/enrollments">
          ← Back to Enrollment
        </Link>
        <header className="admin-student-detail-header">
          <div className="admin-student-identity">
            <span className="student-avatar large">{getInitials(studentName)}</span>
            <div>
              <div className="eyebrow orange-text">Enrollment profile</div>
              <h1>{studentName}</h1>
              <p>
                {enrollment.studentId} · {enrollment.studentEmail || '—'} · {enrollment.id}
              </p>
              <StatusBadge status={enrollment.status} />
            </div>
          </div>
          <div>
            <button
              className="outline-button"
              type="button"
              onClick={() => {
                setNextStatus(enrollment.status)
                setStatusOpen(true)
                setNotice(null)
              }}
            >
              Change Status
            </button>
            <button
              className="button"
              type="button"
              onClick={() => {
                setEditOpen(true)
                setNotice(null)
              }}
            >
              Edit Enrollment
            </button>
          </div>
        </header>
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid
          className="student-admin-stats enrollment-detail-stats"
          items={[
            {
              label: 'Enrollment ID',
              value: <span title={enrollment.id}>{enrollment.id}</span>,
            },
            { label: 'Enrollment Date', value: enrollment.date },
            { label: 'Program Type', value: enrollment.type },
            {
              label: 'Academic Placement',
              value: short ? 'Modules' : `${yearLabel(enrollment)} · ${semesterLabel(enrollment)}`,
            },
          ]}
        />
        <div className="enrollment-detail-grid">
          <div>
            <section className="admin-panel">
              <div className="eyebrow">Student</div>
              <h2>Student Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Name</dt>
                  <dd>{studentName}</dd>
                </div>
                <div>
                  <dt>Student ID</dt>
                  <dd>{enrollment.studentId}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{enrollment.studentEmail || '—'}</dd>
                </div>
              </dl>
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Program</div>
              <h2>Program Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Program</dt>
                  <dd>{enrollment.programName || enrollment.programId || '—'}</dd>
                </div>
                <div>
                  <dt>Program Type</dt>
                  <dd>{enrollment.type}</dd>
                </div>
                <div>
                  <dt>Program Code</dt>
                  <dd>{enrollment.programId || '—'}</dd>
                </div>
              </dl>
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Enrollment History</div>
              <h2>Other Records</h2>
              {history.length ? (
                <div className="enrollment-history">
                  {history.map((item) => (
                    <div key={item.id}>
                      <span
                        className={`history-dot ${
                          item.status === 'Active'
                            ? 'active'
                            : item.status === 'Completed'
                              ? 'completed'
                              : ''
                        }`}
                      />
                      <p>
                        <strong>
                          {item.programName || item.programId} · {item.date}
                        </strong>
                        <small>
                          {item.academicYearId
                            ? `${item.academicYearName || '—'} · ${item.semesterName || '—'}`
                            : 'Short Course'}{' '}
                          · {item.status}
                        </small>
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="panel-muted">No other enrollment records for this student.</p>
              )}
            </section>
          </div>
          <aside>
            <section className="admin-panel">
              <div className="eyebrow">Academic placement</div>
              <h2>{short ? 'Short Course Learning Path' : 'Academic Placement'}</h2>
              {short ? (
                <div className="enrollment-path">
                  <span>Student</span>
                  <b>→</b>
                  <span>Short Course</span>
                  <b>→</b>
                  <span>Modules</span>
                  <b>→</b>
                  <span>Lessons</span>
                  <b>→</b>
                  <span>Certificate</span>
                </div>
              ) : (
                <dl className="profile-detail-list">
                  <div>
                    <dt>Academic Year</dt>
                    <dd>{yearLabel(enrollment)}</dd>
                  </div>
                  <div>
                    <dt>Semester</dt>
                    <dd>{semesterLabel(enrollment)}</dd>
                  </div>
                  <div>
                    <dt>Enrollment Date</dt>
                    <dd>{enrollment.date}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <StatusBadge status={enrollment.status} />
                    </dd>
                  </div>
                </dl>
              )}
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Enrolled Courses</div>
              <h2>{short ? 'Course Modules' : 'Current Courses'}</h2>
              {courses.length === 0 ? (
                <p className="panel-muted">
                  {short
                    ? 'No course enrollments are linked to this short course yet.'
                    : 'No course offerings are linked to this program enrollment yet.'}
                </p>
              ) : (
                courses.map((course) => (
                  <div className="enrolled-course-row" key={course.id}>
                    <span className="course-code-badge">{course.courseCode}</span>
                    <div>
                      <strong>{course.courseName}</strong>
                      <span>
                        {course.instructorName}
                        {course.credits != null ? ` · ${course.credits} credits` : ''}
                      </span>
                    </div>
                    <span className={`student-status ${mapCourseStatus(course.status).toLowerCase()}`}>
                      {mapCourseStatus(course.status)}
                    </span>
                  </div>
                ))
              )}
            </section>
          </aside>
        </div>
        {editOpen ? (
          <EnrollmentFormModal
            enrollment={enrollment}
            options={options}
            onClose={() => setEditOpen(false)}
            onSaved={(result) => {
              setEditOpen(false)
              setNotice({
                tone: result.courseSync?.error ? 'error' : 'success',
                text: result.message,
              })
            }}
          />
        ) : null}
        {statusOpen ? (
          <Modal onClose={pending ? () => undefined : () => setStatusOpen(false)}>
            <div className="eyebrow orange-text">Enrollment status</div>
            <h2>
              {enrollment.status === 'Pending'
                ? 'Admit or update this application?'
                : 'Change enrollment status?'}
            </h2>
            <p className="modal-muted">Choose the new status for {studentName}.</p>
            <select
              value={nextStatus}
              onChange={(event) => setNextStatus(event.target.value as EnrollmentStatus)}
              aria-label="Enrollment status"
              disabled={pending}
            >
              <option>Pending</option>
              <option>Active</option>
              <option>Completed</option>
              <option>Rejected</option>
              <option>Suspended</option>
              <option>Withdrawn</option>
            </select>
            <div className="modal-actions">
              <button
                className="outline-button"
                type="button"
                disabled={pending}
                onClick={() => setStatusOpen(false)}
              >
                Cancel
              </button>
              <button
                className="button"
                type="button"
                disabled={pending}
                onClick={handleStatusConfirm}
              >
                {pending ? 'Updating…' : 'Confirm Status'}
              </button>
            </div>
          </Modal>
        ) : null}
      </section>
    </>
  )
}
