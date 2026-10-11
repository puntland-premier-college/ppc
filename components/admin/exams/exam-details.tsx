'use client'

import Link from 'next/link'
import { useState } from 'react'

import { NavButton } from '@/components/shared/nav-button'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { resolveCourseName, resolveProgramName, resolveSemesterName, resolveYearName } from '@/data/resolve'
import type { Exam } from '@/types'

export function AdminExamDetails({ exam }: { exam: Exam }) {
  const [notice, setNotice] = useState('')
  const courseName = resolveCourseName(exam.courseCode)
  const programName = resolveProgramName(exam.programId)
  const yearName = resolveYearName(exam.academicYearId)
  const semesterName = resolveSemesterName(exam.semesterId)
  return (
    <>
      <section className="dashboard-content exam-details-page">
        <Link className="back-course-link" href="/admin/exams">
          ← Back to Exams & Results
        </Link>
        <header className="admin-student-detail-header">
          <div>
            <div className="eyebrow orange-text">Exam profile</div>
            <h1>{exam.title}</h1>
            <p>
              {courseName} · {programName} · {yearName} · {semesterName}
            </p>
            <StatusBadge status={exam.status} />
          </div>
          <div className="admin-course-actions">
            <button className="outline-button">Edit Exam</button>
            <NavButton className="outline-button" href="/admin/students">
              View Students
            </NavButton>
            <button className="button" onClick={() => setNotice('Results entry opened in prototype.')}>
              Manage Results
            </button>
          </div>
        </header>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats exam-detail-stats"
          items={[
            { label: 'Total Students', value: exam.students },
            { label: 'Submitted', value: exam.submitted },
            { label: 'Not Submitted', value: exam.students - exam.submitted },
            { label: 'Graded', value: exam.graded },
            { label: 'Pending', value: exam.students - exam.graded },
          ]}
        />
        <div className="exam-detail-grid">
          <section className="admin-panel">
            <div className="eyebrow">Exam information</div>
            <h2>Exam Information</h2>
            <dl className="profile-detail-list">
              <div>
                <dt>Course</dt>
                <dd>
                  {courseName} · {exam.courseCode}
                </dd>
              </div>
              <div>
                <dt>Program</dt>
                <dd>{programName}</dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{exam.date}</dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>09:00 AM</dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>{exam.duration}</dd>
              </div>
              <div>
                <dt>Maximum Score</dt>
                <dd>100</dd>
              </div>
            </dl>
          </section>
          <section className="admin-panel">
            <div className="eyebrow">Result workflow</div>
            <h2>Result Status Flow</h2>
            <div className="result-flow">
              {['Exam Created', 'Exam Published', 'Students Take Exam', 'Results Entered', 'Results Reviewed', 'Results Published'].map(
                (step, index) => (
                  <div key={step}>
                    <span className={index < (exam.status === 'Completed' ? 6 : exam.status === 'Ongoing' ? 3 : 2) ? 'done' : ''}>
                      {index + 1}
                    </span>
                    <strong>{step}</strong>
                    {index < 5 && <b>→</b>}
                  </div>
                ),
              )}
            </div>
          </section>
        </div>
      </section>
    </>
  )
}
