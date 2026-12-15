'use client'

import Link from 'next/link'
import { useState } from 'react'

import { AcademicYearFormModal } from '@/components/admin/academic/academic-year-form-modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { formatSemesterDates } from '@/lib/admin/curriculum-shared'
import type {
  AcademicProgramOption,
  AdminAcademicYear,
  AdminSemester,
} from '@/lib/admin/academic'

export function AdminAcademicYearDetails({
  year,
  semesters,
  programs,
}: {
  year: AdminAcademicYear
  semesters: AdminSemester[]
  programs: AcademicProgramOption[]
}) {
  const [edit, setEdit] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  return (
    <section className="dashboard-content program-details-page">
      <Link className="back-course-link" href="/admin/academics/academic-years">
        ← Back to Academic Years
      </Link>
      <header className="program-detail-hero">
        <div>
          <div className="eyebrow orange-text">
            {year.programCode} · Year {year.yearNumber}
          </div>
          <h1>{year.name}</h1>
          <p>
            {year.programName} · {year.semesterCount} semester{year.semesterCount === 1 ? '' : 's'}
          </p>
          <StatusBadge status={year.status} />
        </div>
        <div className="program-detail-actions">
          <button className="outline-button" type="button" onClick={() => setEdit(true)}>
            Edit Academic Year
          </button>
          <Link className="button" href="/admin/academics/semesters">
            Manage Semesters
          </Link>
        </div>
      </header>
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      <StatGrid
        className="student-admin-stats"
        items={[
          { label: 'Year Number', value: String(year.yearNumber) },
          { label: 'Semesters', value: String(year.semesterCount) },
          { label: 'Status', value: year.status },
          { label: 'Program', value: year.programCode },
        ]}
      />
      <div className="admin-panel">
        <div className="eyebrow">Semesters in this year</div>
        <h2>Semesters</h2>
        {semesters.length ? (
          <div className="managed-student-table-wrap">
            <table className="managed-student-table">
              <thead>
                <tr>
                  <th>Semester</th>
                  <th>Number</th>
                  <th>Dates</th>
                  <th>Courses</th>
                  <th>Students</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {semesters.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.semesterNumber}</td>
                    <td className="semester-dates-cell">{formatSemesterDates(item.startDate, item.endDate) || 'Not set'}</td>
                    <td>{item.courseCount}</td>
                    <td>{item.studentCount}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>
                      <Link className="text-link" href={`/admin/academics/semesters/${item.id}`}>
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="panel-muted">No semesters are linked to this academic year yet.</p>
        )}
      </div>
      {edit ? (
        <AcademicYearFormModal
          year={year}
          programs={programs}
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
