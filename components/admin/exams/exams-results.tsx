'use client'

import Link from 'next/link'
import { useState } from 'react'

import { ExamFormModal } from '@/components/admin/exams/exam-form-modal'
import { ResultEditorModal } from '@/components/admin/exams/result-editor-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { exams, examResults, getExam } from '@/data/assessments'
import { resolveCourseName, resolveExamResult, resolveProgramName, resolveSemesterName, resolveYearName } from '@/data/resolve'
import type { ExamResult } from '@/types'

export function AdminExams() {
  const [tab, setTab] = useState('All Exams')
  const [view, setView] = useState<'exams' | 'results'>('exams')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState(false)
  const [resultEditor, setResultEditor] = useState<ExamResult | null>(null)
  const [notice, setNotice] = useState('')
  const filteredExams = exams.filter((item) => {
    const courseName = resolveCourseName(item.courseCode)
    const programName = resolveProgramName(item.programId)
    return (
      (tab === 'All Exams' ||
        (tab === 'Upcoming' ? item.status === 'Upcoming' : tab === 'Ongoing' ? item.status === 'Ongoing' : item.status === 'Completed')) &&
      (status === 'All' || item.status === status) &&
      `${item.title} ${courseName} ${programName}`.toLowerCase().includes(query.toLowerCase())
    )
  })
  const resultRows = examResults.map((item) => resolveExamResult(item, getExam(item.examId)))
  const filteredResults = resultRows.filter(
    (item) =>
      `${item.studentName} ${item.studentId} ${item.courseName} ${item.examTitle}`.toLowerCase().includes(query.toLowerCase()) &&
      (status === 'All' || item.status === status),
  )
  return (
    <>
      <section className="dashboard-content exams-results-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title={<>Exams & Results</>}
          description="Manage exams, assessments, grades, and student academic results."
        >
          <div className="admin-course-actions">
            <button className="outline-button" onClick={() => setNotice('Results export prepared in prototype.')}>
              Export Results
            </button>
            <button
              className="button"
              onClick={() => {
                setModal(true)
                setNotice('')
              }}
            >
              Create Exam
            </button>
          </div>
        </PageHeader>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats exam-stats"
          items={[
            { label: 'Total Exams', value: '48' },
            { label: 'Upcoming Exams', value: '12' },
            { label: 'Completed Exams', value: '31' },
            { label: 'Results Pending', value: '86' },
          ]}
        />
        <StatGrid
          className="student-admin-stats result-overview-stats"
          items={[
            { label: 'Average Score', value: '76%' },
            { label: 'Highest Score', value: '98%' },
            { label: 'Lowest Score', value: '42%' },
            { label: 'Pass Rate', value: '88%' },
            { label: 'Published', value: '142' },
            { label: 'Pending', value: '24' },
          ]}
        />
        <div className="results-view-toggle">
          <button className={view === 'exams' ? 'active' : ''} onClick={() => setView('exams')}>
            Exams
          </button>
          <button className={view === 'results' ? 'active' : ''} onClick={() => setView('results')}>
            Results
          </button>
        </div>
        {view === 'exams' ? (
          <>
            <div className="enrollment-tabs">
              {['All Exams', 'Upcoming', 'Ongoing', 'Completed'].map((item) => (
                <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>
                  {item}
                </button>
              ))}
              <button className={tab === 'Results' ? 'active' : ''} onClick={() => setView('results')}>
                Results
              </button>
            </div>
            <div className="admin-student-filters exam-filters">
              <SearchInput value={query} onChange={setQuery} placeholder="Search exams, courses, or programs..." label="Search exams" />
              <select aria-label="Filter by program">
                <option>All Programs</option>
                <option>Bachelor Programs</option>
                <option>Diploma Programs</option>
              </select>
              <select aria-label="Filter by course">
                <option>All Courses</option>
                <option>CS101</option>
                <option>BUS102</option>
              </select>
              <select aria-label="Filter by academic year">
                <option>All Years</option>
                <option>Year 1</option>
                <option>Year 2</option>
              </select>
              <select aria-label="Filter by semester">
                <option>All Semesters</option>
                <option>Semester 1</option>
                <option>Semester 2</option>
              </select>
              <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
                <option>All</option>
                <option>Upcoming</option>
                <option>Ongoing</option>
                <option>Completed</option>
              </select>
            </div>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table exams-table">
                <caption className="sr-only">Exams list</caption>
                <thead>
                  <tr>
                    <th>Exam</th>
                    <th>Course</th>
                    <th>Program</th>
                    <th>Academic Year</th>
                    <th>Semester</th>
                    <th>Exam Date</th>
                    <th>Duration</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExams.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong className="program-name-cell">{item.title}</strong>
                      </td>
                      <td>
                        {resolveCourseName(item.courseCode)} · {item.courseCode}
                      </td>
                      <td>{resolveProgramName(item.programId)}</td>
                      <td>{resolveYearName(item.academicYearId)}</td>
                      <td>{resolveSemesterName(item.semesterId)}</td>
                      <td>{item.date}</td>
                      <td>{item.duration}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <Link className="text-link" href={`/admin/exams/${item.id}`}>
                          View
                        </Link>
                        <button className="text-link">Edit</button>
                        <button className="text-link" onClick={() => setNotice('Results manager opened in prototype.')}>
                          Manage Results
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <div className="results-action-row">
              <div>
                <div className="eyebrow">Student results</div>
                <h2>Results</h2>
              </div>
              <div>
                <button className="outline-button" onClick={() => setNotice('Results import is available in a future release.')}>
                  Import Results
                </button>
                <button className="button" onClick={() => setResultEditor(examResults[2])}>
                  Enter Results
                </button>
              </div>
            </div>
            <div className="admin-student-filters exam-filters">
              <SearchInput value={query} onChange={setQuery} placeholder="Search student name or ID..." label="Search results" />
              <select aria-label="Filter result program">
                <option>All Programs</option>
              </select>
              <select aria-label="Filter result course">
                <option>All Courses</option>
              </select>
              <select aria-label="Filter result exam">
                <option>All Exams</option>
              </select>
              <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter result status">
                <option>All</option>
                <option>Pending</option>
                <option>Graded</option>
                <option>Published</option>
              </select>
            </div>
            <div className="managed-student-table-wrap">
              <table className="managed-student-table results-table">
                <caption className="sr-only">Student results list</caption>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Program</th>
                    <th>Course</th>
                    <th>Exam</th>
                    <th>Score</th>
                    <th>Grade</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((item) => (
                    <tr key={`${item.studentId}-${item.examId}`}>
                      <td>
                        <strong>{item.studentName}</strong>
                      </td>
                      <td>{item.studentId}</td>
                      <td>{item.programName}</td>
                      <td>{item.courseName}</td>
                      <td>{item.examTitle}</td>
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
                        <button className="text-link" onClick={() =>
                          setResultEditor({
                            examId: item.examId,
                            studentId: item.studentId,
                            score: item.score,
                            grade: item.grade,
                            status: item.status,
                            remarks: item.remarks,
                          })
                        }>
                          View
                        </button>
                        <button className="text-link" onClick={() =>
                          setResultEditor({
                            examId: item.examId,
                            studentId: item.studentId,
                            score: item.score,
                            grade: item.grade,
                            status: item.status,
                            remarks: item.remarks,
                          })
                        }>
                          Edit Result
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {modal && (
          <ExamFormModal
            onClose={() => setModal(false)}
            onSaved={(message) => {
              setModal(false)
              setNotice(message)
            }}
          />
        )}
        {resultEditor && (
          <ResultEditorModal
            result={resultEditor}
            onClose={() => setResultEditor(null)}
            onSaved={(message) => {
              setResultEditor(null)
              setNotice(message)
            }}
          />
        )}
      </section>
    </>
  )
}
