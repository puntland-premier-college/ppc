'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { ExamFormModal } from '@/components/admin/exams/exam-form-modal'
import { ResultEditorModal } from '@/components/admin/exams/result-editor-modal'
import { Notice } from '@/components/shared/notice'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import {
  formatStartTime,
  type EligibleExamStudent,
  type ExamFormOptions,
} from '@/lib/admin/exam-shared'
import type { Exam, ExamResult } from '@/types'

export function AdminExamDetails({
  exam,
  results,
  eligibleStudents,
  options,
}: {
  exam: Exam
  results: ExamResult[]
  eligibleStudents: EligibleExamStudent[]
  options: ExamFormOptions
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [resultEditor, setResultEditor] = useState<ExamResult | null | undefined>(undefined)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )

  const takenStudentUserIds = useMemo(
    () => results.map((item) => item.studentUserId || '').filter(Boolean),
    [results],
  )

  const studentsWithoutResult = useMemo(
    () =>
      eligibleStudents.filter((item) => !takenStudentUserIds.includes(item.userId)),
    [eligibleStudents, takenStudentUserIds],
  )

  const filteredResults = useMemo(
    () =>
      results.filter((item) => {
        if (status !== 'All' && item.status !== status) return false
        const haystack =
          `${item.studentName || ''} ${item.studentId} ${item.grade} ${item.score}`.toLowerCase()
        return haystack.includes(query.toLowerCase())
      }),
    [results, status, query],
  )

  const pendingCount = Math.max(0, (exam.students || 0) - (exam.graded || 0))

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
              {exam.courseName || exam.courseCode} · {exam.programName || exam.programId} ·{' '}
              {exam.academicYearName || '—'} · {exam.semesterName || '—'}
            </p>
            <StatusBadge status={exam.status} />
          </div>
          <div className="admin-course-actions">
            <button
              className="outline-button"
              type="button"
              onClick={() => {
                setEditOpen(true)
                setNotice(null)
              }}
            >
              Edit Exam
            </button>
            <button
              className="button"
              type="button"
              disabled={studentsWithoutResult.length === 0 && results.length === 0}
              onClick={() => {
                setResultEditor(null)
                setNotice(null)
              }}
            >
              Enter Result
            </button>
          </div>
        </header>
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid
          className="student-admin-stats exam-detail-stats"
          items={[
            { label: 'Eligible Students', value: String(exam.students) },
            { label: 'Results Entered', value: String(exam.submitted) },
            { label: 'Published', value: String(exam.graded) },
            { label: 'Pending Publish', value: String(pendingCount) },
            { label: 'Max Score', value: String(exam.maxScore ?? 100) },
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
                  {exam.courseName || '—'} · {exam.courseCode}
                </dd>
              </div>
              <div>
                <dt>Program</dt>
                <dd>{exam.programName || exam.programId || '—'}</dd>
              </div>
              <div>
                <dt>Exam Type</dt>
                <dd>{exam.examType || '—'}</dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{exam.date}</dd>
              </div>
              <div>
                <dt>Time (EAT)</dt>
                <dd>
                  {formatStartTime(exam.startTime)}
                  {exam.startTime ? ' EAT' : ''}
                </dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>{exam.duration}</dd>
              </div>
              <div>
                <dt>Maximum Score</dt>
                <dd>{exam.maxScore ?? 100}</dd>
              </div>
              <div>
                <dt>Instructions</dt>
                <dd>{exam.instructions || '—'}</dd>
              </div>
            </dl>
          </section>
          <section className="admin-panel">
            <div className="eyebrow">Lifecycle</div>
            <h2>Exam Status</h2>
            <div className="result-flow">
              {['Draft', 'Scheduled', 'Open', 'Closed', 'Published'].map((step, index, all) => {
                const order = ['Draft', 'Scheduled', 'Open', 'Closed', 'Published']
                const current = order.indexOf(exam.status)
                const stepIndex = order.indexOf(step)
                const done =
                  exam.status === 'Cancelled'
                    ? false
                    : current >= 0 && stepIndex >= 0 && stepIndex <= current
                return (
                  <div key={step}>
                    <span className={done ? 'done' : ''}>{index + 1}</span>
                    <strong>{step}</strong>
                    {index < all.length - 1 && <b>→</b>}
                  </div>
                )
              })}
            </div>
            {exam.status === 'Cancelled' ? (
              <p className="panel-muted">This exam is cancelled.</p>
            ) : null}
          </section>
        </div>

        <section className="admin-panel" style={{ marginTop: 18 }}>
          <div className="results-action-row">
            <div>
              <div className="eyebrow">Student results</div>
              <h2>Results</h2>
            </div>
            <div>
              <button
                className="button"
                type="button"
                disabled={studentsWithoutResult.length === 0}
                onClick={() => {
                  setResultEditor(null)
                  setNotice(null)
                }}
              >
                Enter Result
              </button>
            </div>
          </div>
          <div className="admin-student-filters exam-filters">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search student name or ID..."
              label="Search results"
            />
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              aria-label="Filter result status"
            >
              <option>All</option>
              <option>Draft</option>
              <option>Published</option>
              <option>Withheld</option>
            </select>
          </div>
          {filteredResults.length ? (
            <div className="managed-student-table-wrap">
              <table className="managed-student-table results-table">
                <caption className="sr-only">Student results for this exam</caption>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Score</th>
                    <th>Grade</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((item) => (
                    <tr key={item.id || `${item.studentId}-${item.examId}`}>
                      <td>
                        <strong>{item.studentName || item.studentId}</strong>
                      </td>
                      <td>{item.studentId}</td>
                      <td>
                        <strong>{item.score}</strong>
                      </td>
                      <td>
                        <span className="grade-badge">{item.grade}</span>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <button
                          className="text-link"
                          type="button"
                          onClick={() => {
                            setResultEditor(item)
                            setNotice(null)
                          }}
                        >
                          Edit Result
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="panel-muted">
              {results.length === 0
                ? studentsWithoutResult.length === 0
                  ? 'No eligible students are enrolled in this course offering yet.'
                  : 'No results entered yet. Enter a score for an eligible student.'
                : 'No results match your filters.'}
            </p>
          )}
          {studentsWithoutResult.length > 0 ? (
            <p className="panel-muted">
              {studentsWithoutResult.length} eligible student
              {studentsWithoutResult.length === 1 ? '' : 's'} still without a result.
            </p>
          ) : null}
        </section>

        {editOpen ? (
          <ExamFormModal
            exam={exam}
            options={options}
            onClose={() => setEditOpen(false)}
            onSaved={(result) => {
              setEditOpen(false)
              setNotice({ tone: 'success', text: result.message })
            }}
          />
        ) : null}
        {resultEditor !== undefined ? (
          <ResultEditorModal
            exam={exam}
            result={resultEditor}
            eligibleStudents={
              resultEditor ? eligibleStudents : studentsWithoutResult
            }
            takenStudentUserIds={takenStudentUserIds}
            onClose={() => setResultEditor(undefined)}
            onSaved={(result) => {
              setResultEditor(undefined)
              setNotice({ tone: 'success', text: result.message })
            }}
          />
        ) : null}
      </section>
    </>
  )
}
