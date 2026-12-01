'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createSemester, updateSemester } from '@/lib/admin/academic-actions'
import type { AcademicMutationResult } from '@/lib/admin/academic-mutations'
import type { AcademicYearOption, AdminSemester } from '@/lib/admin/academic'
import { suggestNextSemester } from '@/lib/admin/suggest-next-semester'

export type SemesterFormSaveResult = Extract<AcademicMutationResult, { ok: true }>

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function emptySuggestion() {
  return { name: '', semesterNumber: 1, startDate: '', endDate: '' }
}

export function SemesterFormModal({
  semester,
  years,
  semesters,
  onClose,
  onSaved,
}: {
  semester?: AdminSemester
  years: AcademicYearOption[]
  /** All loaded semesters — filtered by selected academic year for suggestions. */
  semesters: AdminSemester[]
  onClose: () => void
  onSaved: (result: SemesterFormSaveResult) => void
}) {
  const isEdit = Boolean(semester)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const initialYearId = semester?.academicYearId || years[0]?.id || ''
  const initialYear = years.find((item) => item.id === initialYearId)
  const initialExisting = semesters.filter((item) => item.academicYearId === initialYearId)
  const initialSuggestion =
    !isEdit && initialYearId
      ? suggestNextSemester(initialExisting, initialYear?.startDate, initialYear?.endDate)
      : emptySuggestion()

  const [academicYearId, setAcademicYearId] = useState(initialYearId)
  const [name, setName] = useState(semester?.name ?? initialSuggestion.name)
  const [semesterNumber, setSemesterNumber] = useState(
    String(semester?.semesterNumber ?? initialSuggestion.semesterNumber),
  )
  const [startDate, setStartDate] = useState(isEdit ? '' : initialSuggestion.startDate)
  const [endDate, setEndDate] = useState(isEdit ? '' : initialSuggestion.endDate)
  const [status, setStatus] = useState(semester?.status || 'Draft')

  // Only auto-refresh suggested fields that the user has not touched.
  const [nameTouched, setNameTouched] = useState(isEdit)
  const [numberTouched, setNumberTouched] = useState(isEdit)
  const [startTouched, setStartTouched] = useState(isEdit)
  const [endTouched, setEndTouched] = useState(isEdit)

  function applyYearSuggestion(nextYearId: string, forceAll: boolean) {
    const year = years.find((item) => item.id === nextYearId)
    const existing = semesters.filter(
      (item) => item.academicYearId === nextYearId && item.id !== semester?.id,
    )
    const suggestion = nextYearId
      ? suggestNextSemester(existing, year?.startDate, year?.endDate)
      : emptySuggestion()

    if (forceAll || !nameTouched) setName(suggestion.name)
    if (forceAll || !numberTouched) setSemesterNumber(String(suggestion.semesterNumber))
    if (forceAll || !startTouched) setStartDate(suggestion.startDate)
    if (forceAll || !endTouched) setEndDate(suggestion.endDate)
  }

  function handleYearChange(nextYearId: string) {
    setAcademicYearId(nextYearId)
    if (!isEdit) applyYearSuggestion(nextYearId, false)
  }

  function validateLocal(): string | null {
    const trimmed = name.trim()
    if (!trimmed) return 'Semester name is required.'
    if (trimmed.length < 2) return 'Semester name is required.'
    if (!academicYearId) return 'Academic year is required.'
    const number = Number(semesterNumber)
    if (!Number.isInteger(number) || number <= 0) {
      return 'Semester number must be a positive integer (e.g. 1 for Semester 1).'
    }
    if (startDate && endDate && startDate >= endDate) {
      return 'End date must be after the start date.'
    }
    const normalized = normalizeName(trimmed)
    const duplicate = semesters.some(
      (item) =>
        item.academicYearId === academicYearId &&
        item.id !== semester?.id &&
        normalizeName(item.name) === normalized,
    )
    if (duplicate) {
      return 'This academic year already has a semester with that name.'
    }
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
      <p className="modal-muted">
        {isEdit
          ? 'Update the semester under its academic year. Name and number must stay unique within that year.'
          : 'Selecting an academic year suggests the next semester name, number, and date window. You can edit any suggested value.'}
      </p>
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
              value={academicYearId}
              onChange={(event) => handleYearChange(event.target.value)}
            >
              <option value="">Select academic year</option>
              {years.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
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
              value={name}
              onChange={(event) => {
                setNameTouched(true)
                setName(event.target.value)
              }}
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
              value={semesterNumber}
              onChange={(event) => {
                setNumberTouched(true)
                setSemesterNumber(event.target.value)
              }}
              placeholder="1"
            />
            <span className="provision-password-hint">
              Unique per academic year (database constraint on year + semester number).
            </span>
          </label>
          <label>
            Start Date
            <input
              type="date"
              name="startDate"
              disabled={pending}
              value={startDate}
              onChange={(event) => {
                setStartTouched(true)
                setStartDate(event.target.value)
              }}
            />
          </label>
          <label>
            End Date
            <input
              type="date"
              name="endDate"
              disabled={pending}
              value={endDate}
              onChange={(event) => {
                setEndTouched(true)
                setEndDate(event.target.value)
              }}
            />
          </label>
          <label>
            Status
            <select
              name="status"
              disabled={pending}
              value={status}
              onChange={(event) => setStatus(event.target.value as typeof status)}
            >
              <option>Draft</option>
              <option>Active</option>
              <option>Archived</option>
            </select>
          </label>
        </div>
        <p className="modal-muted">
          Start and end dates are suggested from the academic year calendar and stay editable.
          They are validated here; storing them in the database needs the optional semester dates
          migration (not applied yet).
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
