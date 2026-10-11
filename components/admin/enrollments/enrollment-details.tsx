'use client'

import Link from 'next/link'
import { useState } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getEnrollmentCourses } from '@/data/enrollments'
import { getStructureCourseName } from '@/data/programs'
import {
  resolveEnrollmentProgram,
  resolveEnrollmentStudent,
  resolveInstructorDisplayName,
  resolveProgramName,
  resolveSemesterName,
  resolveYearName,
} from '@/data/resolve'
import { getInitials } from '@/lib/format'
import type { Enrollment } from '@/types'

export function AdminEnrollmentDetails({ enrollment }: { enrollment: Enrollment }) {
  const [statusOpen, setStatusOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const short = enrollment.type === 'Short Course'
  const program = resolveEnrollmentProgram(enrollment)
  const student = resolveEnrollmentStudent(enrollment)
  const enrollmentCourses = getEnrollmentCourses(enrollment)
  const programName = resolveProgramName(enrollment.programId)
  const yearName = resolveYearName(enrollment.academicYearId)
  const semesterName = resolveSemesterName(enrollment.semesterId)
  return (
    <>
      <section className="dashboard-content enrollment-details-page">
        <Link className="back-course-link" href="/admin/enrollments">
          ← Back to Enrollment
        </Link>
        <header className="admin-student-detail-header">
          <div className="admin-student-identity">
            <span className="student-avatar large">{getInitials(student?.name ?? enrollment.studentId)}</span>
            <div>
              <div className="eyebrow orange-text">Enrollment profile</div>
              <h1>{student?.name ?? enrollment.studentId}</h1>
              <p>
                {enrollment.studentId} · {student?.email ?? '—'} · {enrollment.id}
              </p>
              <StatusBadge status={enrollment.status} />
            </div>
          </div>
          <div>
            <button className="outline-button" onClick={() => setStatusOpen(true)}>
              Change Status
            </button>
            <button className="button">Edit Enrollment</button>
          </div>
        </header>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats enrollment-detail-stats"
          items={[
            { label: 'Enrollment ID', value: enrollment.id },
            { label: 'Enrollment Date', value: enrollment.date },
            { label: 'Program Type', value: enrollment.type },
            { label: 'Academic Placement', value: short ? 'Modules' : `${yearName} · ${semesterName}` },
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
                  <dd>{student?.name ?? enrollment.studentId}</dd>
                </div>
                <div>
                  <dt>Student ID</dt>
                  <dd>{enrollment.studentId}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{student?.email ?? '—'}</dd>
                </div>
              </dl>
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Program</div>
              <h2>Program Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Program</dt>
                  <dd>{programName}</dd>
                </div>
                <div>
                  <dt>Program Type</dt>
                  <dd>{enrollment.type}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{program?.department ?? '—'}</dd>
                </div>
                <div>
                  <dt>Duration</dt>
                  <dd>{program?.duration ?? '—'}</dd>
                </div>
              </dl>
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Enrollment History</div>
              <h2>Previous Records</h2>
              <div className="enrollment-history">
                <div>
                  <span className="history-dot active" />
                  <p>
                    <strong>2026 — {programName}</strong>
                    <small>
                      {yearName === '—' ? 'Short Course' : yearName} · {enrollment.status}
                    </small>
                  </p>
                </div>
                <div>
                  <span className="history-dot completed" />
                  <p>
                    <strong>2025 — Foundation Program</strong>
                    <small>Completed · Previous enrollment</small>
                  </p>
                </div>
              </div>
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
                    <dd>{yearName}</dd>
                  </div>
                  <div>
                    <dt>Semester</dt>
                    <dd>{semesterName}</dd>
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
              {short ? (
                <p className="panel-muted">Modules, lessons, assessment, and certificate access follow this short course enrollment.</p>
              ) : (
                enrollmentCourses.map((course) => (
                  <div className="enrolled-course-row" key={course.courseCode}>
                    <span className="course-code-badge">{course.courseCode}</span>
                    <div>
                      <strong>{getStructureCourseName(course.courseCode)}</strong>
                      <span>
                        {resolveInstructorDisplayName(course.instructorId)} · {course.credits} credits
                      </span>
                    </div>
                    <span className="student-status active">Active</span>
                  </div>
                ))
              )}
            </section>
          </aside>
        </div>
        {statusOpen && (
          <Modal onClose={() => setStatusOpen(false)}>
            <div className="eyebrow orange-text">Enrollment status</div>
            <h2>{enrollment.status === 'Pending' ? 'Activate this enrollment?' : 'Change enrollment status?'}</h2>
            <p className="modal-muted">Choose the new status for {student?.name ?? enrollment.studentId}.</p>
            <select defaultValue={enrollment.status} aria-label="Enrollment status">
              <option>Pending</option>
              <option>Active</option>
              <option>Completed</option>
              <option>Rejected</option>
            </select>
            <div className="modal-actions">
              <button className="outline-button" onClick={() => setStatusOpen(false)}>
                Cancel
              </button>
              <button
                className="button"
                onClick={() => {
                  setStatusOpen(false)
                  setNotice('Enrollment status updated successfully.')
                }}
              >
                Confirm Status
              </button>
            </div>
          </Modal>
        )}
      </section>
    </>
  )
}
