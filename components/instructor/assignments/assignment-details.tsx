'use client'

import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { AssignmentModal } from '@/components/instructor/assignments/assignment-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { getSubmissionsForAssignment } from '@/data/assessments'
import { resolveCourseName, resolveStudentName } from '@/data/resolve'
import { getInitials, toStatusClass } from '@/lib/format'
import type { Assignment } from '@/types'

export function InstructorAssignmentDetails({ assignment }: { assignment: Assignment }) {
  const [modal, setModal] = useState<'form' | 'preview' | 'review' | null>(null)
  const [saved, setSaved] = useState(false)
  const [graded, setGraded] = useState(false)
  const gradedCount = assignment.graded + (graded ? 1 : 0)
  const courseName = resolveCourseName(assignment.courseCode)
  const submissions = getSubmissionsForAssignment(assignment.id)
  return (
    <>
      <section className="dashboard-content assignment-details-page">
        <Link className="back-course-link" href="/instructor/assignments">
          ← Back to Assignments
        </Link>
        <PageHeader
          className="assignments-header"
          as="header"
          eyebrow={`${courseName} · Assignment`}
          title={assignment.title}
          description={`Module 4 · Lesson 2 · Due ${assignment.due}`}
        >
          <div className="assignment-detail-actions">
            <button className="outline-button" onClick={() => setModal('preview')}>
              Preview Assignment
            </button>
            <button className="button" onClick={() => setModal('form')}>
              Edit Assignment
            </button>
          </div>
        </PageHeader>
        <div className="assignment-overview">
          <div>
            <span>Status</span>
            <strong className={`assignment-status ${toStatusClass(assignment.status)}`}>{assignment.status}</strong>
          </div>
          <div>
            <span>Course</span>
            <strong>{courseName}</strong>
          </div>
          <div>
            <span>Due date</span>
            <strong>{assignment.due}</strong>
          </div>
          <div>
            <span>Maximum score</span>
            <strong>100 points</strong>
          </div>
        </div>
        <div className="assignment-detail-grid">
          <div>
            <section className="assignment-detail-panel">
              <div className="eyebrow">Assignment overview</div>
              <h2>Instructions</h2>
              <p>
                Analyze the attached business case and prepare a concise recommendation for the leadership team. Explain the core challenge,
                evaluate at least two options, and support your recommendation with evidence from the case.
              </p>
              <div className="requirements">
                <span>File + Text submission</span>
                <span>PDF, DOCX · Max 10 MB</span>
                <span>Passing score: 50 / 100</span>
              </div>
            </section>
            <section className="assignment-detail-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Student submissions</div>
                  <h2>Submissions</h2>
                </div>
                <span className="results-count">{assignment.students} students</span>
              </div>
              <div className="submission-list">
                {submissions.map((item) => (
                  <div className="submission-row" key={item.studentId}>
                    <span className="submission-avatar">{getInitials(resolveStudentName(item.studentId))}</span>
                    <div>
                      <strong>{resolveStudentName(item.studentId)}</strong>
                      <span>
                        {item.studentId} · {item.date}
                      </span>
                    </div>
                    <StatusBadge variant="submission-status" status={item.status} />
                    <b>{item.score}</b>
                    <button className="text-link" onClick={() => setModal('review')}>
                      Review
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <aside>
            <section className="assignment-detail-panel submission-overview">
              <div className="eyebrow">Submission overview</div>
              <h2>Class progress</h2>
              <div>
                <span>Total students</span>
                <strong>{assignment.students}</strong>
              </div>
              <div>
                <span>Submitted</span>
                <strong>{assignment.submitted}</strong>
              </div>
              <div>
                <span>Not submitted</span>
                <strong>{assignment.students - assignment.submitted}</strong>
              </div>
              <div>
                <span>Graded</span>
                <strong>{gradedCount}</strong>
              </div>
              <div>
                <span>Pending grading</span>
                <strong>{Math.max(assignment.submitted - gradedCount, 0)}</strong>
              </div>
              <div className="progress">
                <span style={{ width: `${Math.round((assignment.submitted / assignment.students) * 100)}%` }} />
              </div>
            </section>
            <section className="assignment-detail-panel workflow-card">
              <div className="eyebrow">Workflow</div>
              <h2>Create → Publish → Grade</h2>
              <p>Review submissions, add feedback, and save grades from this page.</p>
              <button className="text-link" onClick={() => setModal('form')}>
                Edit assignment <ArrowRight />
              </button>
            </section>
          </aside>
        </div>
      </section>
      {modal && (
        <AssignmentModal
          assignment={assignment}
          type={modal}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null)
            setSaved(true)
            setGraded(true)
          }}
        />
      )}
      {saved && <Notice className="assignment-save">Grade saved successfully.</Notice>}
    </>
  )
}
