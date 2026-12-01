'use client'

import { Award } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { ProgramCurriculumPanel } from '@/components/admin/programs/program-curriculum-panel'
import { ProgramFormModal } from '@/components/admin/programs/program-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { updateProgram } from '@/lib/admin/program-actions'
import type { AdminProgramCourse } from '@/lib/admin/program-courses'
import type {
  ProgramDepartmentOption,
  ProgramEnrollmentBreakdown,
} from '@/lib/admin/programs'
import { getShortCourseStructure } from '@/data/programs'
import type { Program } from '@/types'

export function AdminProgramDetails({
  program,
  enrollment,
  departments = [],
  curriculum = [],
  curriculumCatalog = [],
  curriculumUnavailable = null,
}: {
  program: Program
  enrollment: ProgramEnrollmentBreakdown
  departments?: ProgramDepartmentOption[]
  curriculum?: AdminProgramCourse[]
  curriculumCatalog?: Array<{ id: string; code: string; title: string }>
  curriculumUnavailable?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const shortModules = getShortCourseStructure(program.code)
  const [moduleOpen, setModuleOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)
  const [archive, setArchive] = useState(false)

  function handleArchive() {
    const formData = new FormData()
    formData.set('code', program.code)
    formData.set('name', program.name)
    formData.set('programType', program.type)
    formData.set('description', program.description || '')
    formData.set('duration', program.duration === '—' ? '' : program.duration)
    formData.set('status', 'Archived')
    formData.set('departmentId', program.departmentId || '')

    startTransition(async () => {
      const result = await updateProgram(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setArchive(false)
        return
      }
      setArchive(false)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  const overview =
    program.description?.trim() ||
    `This ${program.type.toLowerCase()} (${program.code}) is managed in the PPC academic catalog.`

  const orgLine = [
    program.facultyName ? `Faculty: ${program.facultyName}` : null,
    program.department !== 'Unassigned' ? `Department: ${program.department}` : 'Department: Unassigned',
    program.duration,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      <section className="dashboard-content program-details-page">
        <Link className="back-course-link" href="/admin/academics/programs">
          ← Back to Programs
        </Link>
        <header className="program-detail-hero">
          <div>
            <div className="eyebrow orange-text">
              {program.type} · {program.code}
            </div>
            <h1>{program.name}</h1>
            <p>{orgLine}</p>
            <StatusBadge status={program.status} />
          </div>
          <div className="program-detail-actions">
            <button
              className="outline-button"
              type="button"
              onClick={() => {
                setEditOpen(true)
                setNotice(null)
              }}
            >
              Edit Program
            </button>
            <button className="outline-button" type="button" disabled={pending} onClick={() => setArchive(true)}>
              Archive Program
            </button>
            <Link className="button" href="/admin/students">
              View Students
            </Link>
          </div>
        </header>
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid
          className="student-admin-stats program-enrollment-stats"
          items={[
            { label: 'Total Students', value: String(enrollment.total) },
            { label: 'Active Students', value: String(enrollment.active) },
            { label: 'Completed Students', value: String(enrollment.completed) },
            { label: 'Curriculum Courses', value: String(curriculum.length) },
          ]}
        />
        <div className="program-overview-panel admin-panel">
          <div className="eyebrow">Program overview</div>
          <h2>Program Overview</h2>
          <p>{overview}</p>
        </div>
        {program.id ? (
          <ProgramCurriculumPanel
            programId={program.id}
            items={curriculum}
            catalog={curriculumCatalog}
            unavailableMessage={curriculumUnavailable}
          />
        ) : null}
        {program.type === 'Short Course' ? (
          <section className="structure-panel short-structure-panel">
            <div className="structure-heading">
              <div>
                <div className="eyebrow">Learning structure</div>
                <h2>Program → Modules → Lessons → Assessment → Certificate</h2>
              </div>
              <button className="button" type="button" onClick={() => setModuleOpen(true)}>
                + Add Module
              </button>
            </div>
            <div className="structure-flow">
              <span>Program</span>
              <b>→</b>
              <span>Modules</span>
              <b>→</b>
              <span>Lessons</span>
              <b>→</b>
              <span>Assessment</span>
              <b>→</b>
              <span>Certificate</span>
            </div>
            {shortModules.map((module) => (
              <div className="short-module-row" key={module.id}>
                <span className="module-index">{module.name.split(':')[0]}</span>
                <div>
                  <strong>{module.name.split(': ')[1]}</strong>
                  <span>
                    {module.lessons} lessons · {module.status}
                  </span>
                </div>
              </div>
            ))}
            <div className="certificate-row">
              <Award />
              <div>
                <strong>Final Assessment</strong>
                <span>Certificate issued upon successful completion</span>
              </div>
              <span className="student-status active">Certificate</span>
            </div>
            {moduleOpen ? (
              <Modal onClose={() => setModuleOpen(false)}>
                <div className="eyebrow orange-text">Learning structure</div>
                <h2>Add Module</h2>
                <p className="modal-muted">
                  Module structure is not persisted to the database yet. Program catalog fields are managed via Edit
                  Program. Curriculum courses above are persisted.
                </p>
                <div className="modal-actions">
                  <button className="button" type="button" onClick={() => setModuleOpen(false)}>
                    Close
                  </button>
                </div>
              </Modal>
            ) : null}
          </section>
        ) : null}
        {editOpen ? (
          <ProgramFormModal
            program={program}
            departments={departments}
            onClose={() => setEditOpen(false)}
            onSaved={(result) => {
              setEditOpen(false)
              setNotice({ tone: 'success', text: result.message })
            }}
          />
        ) : null}
        {archive ? (
          <Modal onClose={pending ? () => undefined : () => setArchive(false)}>
            <div className="eyebrow orange-text">Program action</div>
            <h2>Archive this program?</h2>
            <p className="modal-muted">
              This will set {program.name} status to Archived in the database. Existing enrollments are not removed.
            </p>
            <div className="modal-actions">
              <button className="outline-button" type="button" disabled={pending} onClick={() => setArchive(false)}>
                Cancel
              </button>
              <button className="button" type="button" disabled={pending} onClick={handleArchive}>
                {pending ? 'Archiving…' : 'Archive Program'}
              </button>
            </div>
          </Modal>
        ) : null}
      </section>
    </>
  )
}
