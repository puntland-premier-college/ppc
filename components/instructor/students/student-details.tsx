'use client'

import Link from 'next/link'
import { useState } from 'react'

import { getInitials, toStatusClass } from '@/lib/format'
import type { InstructorRosterStudent } from '@/types'

export function InstructorStudentDetails({
  student,
  courses,
}: {
  student: InstructorRosterStudent
  courses: InstructorRosterStudent[]
}) {
  const [tab, setTab] = useState('Overview')

  return (
    <section className="dashboard-content student-details-page">
      <Link className="back-course-link" href="/instructor/students">
        ← Back to Students
      </Link>
      <header className="student-detail-header">
        <div className="student-detail-identity">
          <span className="student-avatar large">{getInitials(student.name)}</span>
          <div>
            <div className="eyebrow orange-text">Student profile</div>
            <h1>{student.name}</h1>
            <p>
              {student.id} · {student.programName}
            </p>
          </div>
          <span className={`student-status ${toStatusClass(student.status)}`}>
            {student.status === 'Active' ? 'Active enrollment' : student.status}
          </span>
        </div>
      </header>
      <nav className="student-tabs" aria-label="Student record sections">
        {['Overview', 'Course Progress', 'Assignments', 'Grades'].map((item) => (
          <button
            key={item}
            className={tab === item ? 'active' : ''}
            onClick={() => setTab(item)}
            aria-pressed={tab === item}
          >
            {item}
          </button>
        ))}
      </nav>

      {tab === 'Overview' || tab === 'Course Progress' ? (
        <>
          <div className="student-overview-stats">
            <div>
              <span>Courses with you</span>
              <strong>{courses.length}</strong>
              <small>Assigned offerings</small>
            </div>
            <div>
              <span>Overall Course Progress</span>
              <strong>—</strong>
              <small>Not available to instructors yet</small>
            </div>
            <div>
              <span>Assignments</span>
              <strong>—</strong>
              <small>Not connected on this view yet</small>
            </div>
            <div>
              <span>Last activity</span>
              <strong>—</strong>
              <small>Not connected on this view yet</small>
            </div>
          </div>
          <div className="student-detail-grid">
            <div>
              <section className="student-panel">
                <div className="section-heading">
                  <div>
                    <div className="eyebrow">Enrolled courses</div>
                    <h2>Your courses with this student</h2>
                  </div>
                  <span className="results-count">
                    {courses.length} course{courses.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="course-progress-list">
                  {courses.map((item) => (
                    <div className="course-progress-row" key={item.courseEnrollmentId}>
                      <div className="course-progress-head">
                        <strong>
                          {item.courseCode} — {item.courseName}
                        </strong>
                        <b>{item.status}</b>
                      </div>
                      <div className="course-progress-meta">
                        <span>{item.programName}</span>
                        <span>Progress unavailable</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            <aside>
              <section className="student-panel">
                <div className="eyebrow">Enrollment</div>
                <h2>Program</h2>
                <div className="performance-list">
                  <span>
                    Program <b>{student.programName}</b>
                  </span>
                  <span>
                    Program code <b>{student.programId || '—'}</b>
                  </span>
                  <span>
                    Student number <b>{student.id}</b>
                  </span>
                </div>
              </section>
              <section className="student-panel">
                <div className="eyebrow">Activity</div>
                <h2>Recent activity</h2>
                <p className="panel-muted" style={{ margin: 0 }}>
                  Live activity and lesson progress are not available on the instructor roster yet.
                </p>
              </section>
            </aside>
          </div>
        </>
      ) : (
        <section className="student-panel student-tab-placeholder">
          <h2>{tab}</h2>
          <p>
            {tab} records for this student are not connected to live data on this view yet.
          </p>
        </section>
      )}
    </section>
  )
}
