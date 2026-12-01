'use client'

import Link from 'next/link'
import { useState } from 'react'

import { SemesterFormModal } from '@/components/admin/academic/semester-form-modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { AcademicYearOption, AdminSemester } from '@/lib/admin/academic'

export function AdminSemesterDetails({
  semester,
  years,
  semesters,
}: {
  semester: AdminSemester
  years: AcademicYearOption[]
  semesters: AdminSemester[]
}) {
  const [edit, setEdit] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  return (
    <section className="dashboard-content program-details-page">
      <Link className="back-course-link" href="/admin/academics/semesters">
        ← Back to Semesters
      </Link>
      <header className="program-detail-hero">
        <div>
          <div className="eyebrow orange-text">
            {semester.programCode} · {semester.academicYearName}
          </div>
          <h1>{semester.name}</h1>
          <p>
            {semester.programName} · Semester {semester.semesterNumber}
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
          { label: 'Semester Number', value: String(semester.semesterNumber) },
          { label: 'Course Offerings', value: String(semester.offeringCount) },
          { label: 'Status', value: semester.status },
          { label: 'Program', value: semester.programCode },
        ]}
      />
      <div className="admin-panel">
        <div className="eyebrow">Placement</div>
        <h2>Academic placement</h2>
        <p className="panel-muted">
          Course offerings reference this semester. Hard delete is not available while offerings or other records may
          depend on it; use Archive from the list when retiring a semester.
        </p>
      </div>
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
