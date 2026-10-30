'use client'

import Link from 'next/link'
import { useState } from 'react'

import { ExamFormModal } from '@/components/instructor/exams/exam-form-modal'
import { InstructorQuestionManager } from '@/components/instructor/exams/question-editor'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import {
  formatDurationMinutes,
  formatExamDate,
  formatExamStartTime,
  formatExamType,
} from '@/lib/exams/format'
import { toStatusClass } from '@/lib/format'
import type {
  InstructorExamDetail,
  InstructorOfferingOption,
} from '@/types/exam-cbt'

export function InstructorExamDetails({
  exam,
  offerings,
}: {
  exam: InstructorExamDetail
  offerings: InstructorOfferingOption[]
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [preview, setPreview] = useState(false)

  return (
    <section className="dashboard-content assignment-details-page">
      <Link className="back-course-link" href="/instructor/exams">
        ← Back to Exams
      </Link>
      <PageHeader
        className="assignments-header"
        as="header"
        eyebrow={`${exam.courseCode} · ${formatExamType(exam.examType)}`}
        title={exam.title}
        description={exam.courseName}
      >
        <div className="assignment-detail-actions">
          <button
            type="button"
            className="outline-button"
            onClick={() => setPreview(true)}
          >
            Preview
          </button>
          <button type="button" className="button" onClick={() => setEditOpen(true)}>
            Edit Exam
          </button>
        </div>
      </PageHeader>

      {exam.structureLocked ? (
        <Notice tone="success">
          A student attempt already exists. Question structure and core timing
          fields cannot be changed.
        </Notice>
      ) : null}

      <div className="assignment-overview">
        <div>
          <span>Status</span>
          <strong className={`assignment-status ${toStatusClass(exam.statusLabel)}`}>
            {exam.statusLabel}
          </strong>
        </div>
        <div>
          <span>Date (EAT)</span>
          <strong>{formatExamDate(exam.examDate)}</strong>
        </div>
        <div>
          <span>Start time (EAT)</span>
          <strong>{formatExamStartTime(exam.startTime)}</strong>
        </div>
        <div>
          <span>Duration</span>
          <strong>{formatDurationMinutes(exam.durationMinutes)}</strong>
        </div>
        <div>
          <span>Total marks</span>
          <strong>{exam.maxScore}</strong>
        </div>
        <div>
          <span>Enrolled</span>
          <strong>{exam.stats.enrolledCount}</strong>
        </div>
        <div>
          <span>Started</span>
          <strong>{exam.stats.startedCount}</strong>
        </div>
        <div>
          <span>Submitted</span>
          <strong>{exam.stats.submittedCount}</strong>
        </div>
        <div>
          <span>Graded</span>
          <strong>{exam.stats.gradedCount}</strong>
        </div>
        <div>
          <span>Average</span>
          <strong>{exam.stats.averageScore ?? '—'}</strong>
        </div>
        <div>
          <span>High / Low</span>
          <strong>
            {exam.stats.highestScore != null && exam.stats.lowestScore != null
              ? `${exam.stats.highestScore} / ${exam.stats.lowestScore}`
              : '—'}
          </strong>
        </div>
      </div>

      <div className="assignment-detail-grid">
        <div>
          <section className="assignment-detail-panel">
            <div className="eyebrow">Exam overview</div>
            <h2>Instructions</h2>
            {exam.instructions ? (
              <p style={{ whiteSpace: 'pre-wrap' }}>{exam.instructions}</p>
            ) : (
              <p className="modal-muted">No instructions provided.</p>
            )}
            <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
              <Link
                href={`/instructor/exams/${exam.id}/questions`}
                className="outline-button"
              >
                Manage questions
              </Link>
              <Link
                href={`/instructor/exams/${exam.id}/submissions`}
                className="outline-button"
              >
                View submissions
              </Link>
            </div>
          </section>
        </div>
        <InstructorQuestionManager exam={exam} />
      </div>

      {editOpen ? (
        <ExamFormModal
          mode="edit"
          offerings={offerings}
          exam={exam}
          onClose={() => setEditOpen(false)}
        />
      ) : null}

      {preview ? (
        <Modal className="assignment-modal" onClose={() => setPreview(false)} showClose closeOnBackdrop>
          <div className="eyebrow orange-text">Instructor preview</div>
          <h2>{exam.title}</h2>
          <p className="modal-muted">
            Correct answers are shown here for instructors only and are never
            returned on student routes.
          </p>
          {exam.instructions ? (
            <p style={{ whiteSpace: 'pre-wrap' }}>{exam.instructions}</p>
          ) : null}
          <ol className="exam-question-list">
            {exam.questions.map((q, index) => (
              <li key={q.id} className="exam-question-card">
                <strong>
                  Q{index + 1} ({q.points} marks)
                </strong>
                <p>{q.prompt}</p>
                {q.options.length > 0 ? (
                  <ul>
                    {q.options.map((o) => (
                      <li key={o.id}>
                        {o.label}
                        {q.correctOptionId === o.id ? ' ✓' : ''}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
        </Modal>
      ) : null}
    </section>
  )
}
