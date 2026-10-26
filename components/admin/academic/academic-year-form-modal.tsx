'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  createAcademicYear,
  updateAcademicYear,
} from '@/lib/admin/academic-actions'
import type { AcademicMutationResult } from '@/lib/admin/academic-mutations'
import type { AcademicProgramOption, AdminAcademicYear } from '@/lib/admin/academic'

export type AcademicYearFormSaveResult = Extract<AcademicMutationResult, { ok: true }>

export function AcademicYearFormModal({
  year,
  programs,
  onClose,
  onSaved,
}: {
  year?: AdminAcademicYear
  programs: AcademicProgramOption[]
  onClose: () => void
  onSaved: (result: AcademicYearFormSaveResult) => void
}) {
  const isEdit = Boolean(year)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)

    startTransition(async () => {
      const result = isEdit
        ? await updateAcademicYear(formData)
        : await createAcademicYear(formData)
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
      <h2>{isEdit ? 'Edit Academic Year' : 'Create Academic Year'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {isEdit ? <input type="hidden" name="id" value={year?.id} /> : null}
        <div className="course-form-grid">
          <label className="full-field">
            Program
            <select
              name="programId"
              required
              disabled={pending || programs.length === 0}
              defaultValue={year?.programId || ''}
            >
              <option value="">Select program</option>
              {programs.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
          </label>
          <label>
            Academic Year Name
            <input
              name="name"
              required
              disabled={pending}
              defaultValue={year?.name}
              placeholder="e.g. 2026–2027"
            />
          </label>
          <label>
            Year Number
            <input
              name="yearNumber"
              type="number"
              min={1}
              step={1}
              required
              disabled={pending}
              defaultValue={year?.yearNumber || 1}
              placeholder="1"
            />
            <span className="provision-password-hint">
              Unique per program (database constraint on program + year number).
            </span>
          </label>
          <label>
            Status
            <select name="status" disabled={pending} defaultValue={year?.status || 'Draft'}>
              <option>Draft</option>
              <option>Active</option>
              <option>Archived</option>
            </select>
          </label>
        </div>
        <p className="modal-muted">
          Start and end dates are not stored on academic years in the current database schema.
        </p>
        <div className="modal-actions">
          <button type="button" className="outline-button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Academic Year'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
