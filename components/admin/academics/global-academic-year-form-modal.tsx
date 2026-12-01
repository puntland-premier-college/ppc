'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  createGlobalAcademicYear,
  updateGlobalAcademicYear,
} from '@/lib/admin/global-academic-year-actions'
import type {
  AdminGlobalAcademicYear,
  GlobalAcademicYearStatus,
} from '@/lib/admin/global-academic-years'
import { suggestNextAcademicYear } from '@/lib/admin/suggest-next-academic-year'

function normalizeLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function GlobalAcademicYearFormModal({
  year,
  existingYears,
  onClose,
  onSaved,
}: {
  year?: AdminGlobalAcademicYear
  /** Used for next-year suggestion and duplicate-label checks (create + edit). */
  existingYears: AdminGlobalAcademicYear[]
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const isEdit = Boolean(year)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  // Suggestions only seed create defaults once on mount — later edits are never overwritten.
  const suggestion = suggestNextAcademicYear(existingYears.map((item) => item.label))
  const [label, setLabel] = useState(year?.label ?? suggestion.label)
  const [status, setStatus] = useState<GlobalAcademicYearStatus>(year?.status || 'Upcoming')
  const [startDate, setStartDate] = useState(year?.startDate ?? suggestion.startDate)
  const [endDate, setEndDate] = useState(year?.endDate ?? suggestion.endDate)

  function validateLocal(): string | null {
    const trimmed = label.trim()
    if (!trimmed) return 'Academic year name is required.'
    if (trimmed.length < 2) return 'Year label is required (e.g. 2026–2027).'
    if (startDate && endDate && startDate >= endDate) {
      return 'End date must be after the start date.'
    }
    const normalized = normalizeLabel(trimmed)
    const duplicate = existingYears.some(
      (item) => item.id !== year?.id && normalizeLabel(item.label) === normalized,
    )
    if (duplicate) return 'An academic year with this label already exists.'
    return null
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const localError = validateLocal()
    if (localError) {
      setError(localError)
      return
    }
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      const result = isEdit
        ? await updateGlobalAcademicYear(formData)
        : await createGlobalAcademicYear(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result.message)
    })
  }

  return (
    <Modal className="program-form-modal" onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">Global academic year</div>
      <h2>{isEdit ? 'Edit Academic Year' : 'Create Academic Year'}</h2>
      <p className="modal-muted">
        Shared across all programs. Suggested label and dates follow the college calendar (Sep 1–Jun 30)
        and can be changed before saving.
      </p>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {isEdit ? <input type="hidden" name="id" value={year?.id} /> : null}
        <div className="course-form-grid">
          <label>
            Academic Year
            <input
              name="label"
              required
              disabled={pending}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="e.g. 2026–2027"
            />
          </label>
          <label>
            Status
            <select
              name="status"
              disabled={pending}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as GlobalAcademicYearStatus)
              }
            >
              <option>Upcoming</option>
              <option>Active</option>
              <option>Completed</option>
            </select>
          </label>
          <label>
            Start Date
            <input
              type="date"
              name="startDate"
              disabled={pending}
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </label>
          <label>
            End Date
            <input
              type="date"
              name="endDate"
              disabled={pending}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </label>
        </div>
        <div className="modal-actions">
          <button className="outline-button" type="button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button className="button" type="submit" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Academic Year'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
