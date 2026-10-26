'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createSemester, updateSemester } from '@/lib/admin/academic-actions'
import type { AcademicMutationResult } from '@/lib/admin/academic-mutations'
import type { AcademicYearOption, AdminSemester } from '@/lib/admin/academic'

export type SemesterFormSaveResult = Extract<AcademicMutationResult, { ok: true }>

export function SemesterFormModal({
  semester,
  years,
  onClose,
  onSaved,
}: {
  semester?: AdminSemester
  years: AcademicYearOption[]
  onClose: () => void
  onSaved: (result: SemesterFormSaveResult) => void
}) {
  const isEdit = Boolean(semester)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)

    startTransition(async () => {
      const result = isEdit ? await updateSemester(formData) : await createSemester(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result)
    })
  }

  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">Academic management</div>
      <h2>{isEdit ? 'Edit Semester' : 'Create Semester'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      {years.length === 0 ? (
        <Notice tone="error" className="provision-form-notice">
          No academic years exist yet. Create an academic year before adding semesters.
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {isEdit ? <input type="hidden" name="id" value={semester?.id} /> : null}
        <div className="course-form-grid">
          <label className="full-field">
            Academic Year
            <select
              name="academicYearId"
              required
              disabled={pending || years.length === 0}
              defaultValue={semester?.academicYearId || ''}
            >
              <option value="">Select academic year</option>
              {years.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.programCode} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Semester Name
            <input
              name="name"
              required
              disabled={pending}
              defaultValue={semester?.name}
              placeholder="e.g. Semester 1"
            />
          </label>
          <label>
            Semester Number
            <input
              name="semesterNumber"
              type="number"
              min={1}
              step={1}
              required
              disabled={pending}
              defaultValue={semester?.semesterNumber || 1}
              placeholder="1"
            />
            <span className="provision-password-hint">
              Unique per academic year (database constraint on year + semester number).
            </span>
          </label>
          <label>
            Status
            <select name="status" disabled={pending} defaultValue={semester?.status || 'Draft'}>
              <option>Draft</option>
              <option>Active</option>
              <option>Archived</option>
            </select>
          </label>
        </div>
        <p className="modal-muted">
          Start and end dates are not stored on semesters in the current database schema.
        </p>
        <div className="modal-actions">
          <button type="button" className="outline-button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending || years.length === 0}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Semester'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
