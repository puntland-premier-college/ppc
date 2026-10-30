'use client'

import { BookOpen } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createEnrollment, updateEnrollment } from '@/lib/admin/enrollment-actions'
import type { EnrollmentMutationResult } from '@/lib/admin/enrollment-mutations'
import type { EnrollmentFormOptions } from '@/lib/admin/enrollments'
import { eatTodayIsoDate } from '@/lib/timezone/somalia'
import type { Enrollment } from '@/types'

export type EnrollmentFormSaveResult = Extract<EnrollmentMutationResult, { ok: true }>

export function EnrollmentFormModal({
  enrollment,
  options,
  onClose,
  onSaved,
}: {
  enrollment?: Enrollment
  options: EnrollmentFormOptions
  onClose: () => void
  onSaved: (result: EnrollmentFormSaveResult) => void
}) {
  const isEdit = Boolean(enrollment)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const [studentUserId, setStudentUserId] = useState(enrollment?.studentUserId || '')
  const [programId, setProgramId] = useState(enrollment?.programUuid || '')
  const [academicYearId, setAcademicYearId] = useState(enrollment?.academicYearId || '')
  const [semesterId, setSemesterId] = useState(enrollment?.semesterId || '')
  const [status, setStatus] = useState(enrollment?.status || 'Pending')

  const selectedStudent = options.students.find((item) => item.userId === studentUserId)
  const selectedProgram = options.programs.find((item) => item.id === programId)
  const short = selectedProgram?.type === 'Short Course'

  const programYears = useMemo(
    () =>
      options.academicYears.filter((item) =>
        programId ? item.programId === programId : false,
      ),
    [options.academicYears, programId],
  )

  const yearSemesters = useMemo(
    () =>
      options.semesters.filter((item) =>
        academicYearId ? item.academicYearId === academicYearId : false,
      ),
    [options.semesters, academicYearId],
  )

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    formData.set('studentUserId', studentUserId)
    formData.set('programId', programId)
    formData.set('academicYearId', short ? '' : academicYearId)
    formData.set('semesterId', short ? '' : semesterId)
    formData.set('status', status)

    startTransition(async () => {
      const result = isEdit
        ? await updateEnrollment(formData)
        : await createEnrollment(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved(result)
    })
  }

  return (
    <Modal
      className="enrollment-form-modal"
      onClose={pending ? () => undefined : onClose}
      showClose={!pending}
    >
      <div className="eyebrow orange-text">Enrollment management</div>
      <h2>{isEdit ? 'Edit Enrollment' : 'New Enrollment'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        {isEdit ? <input type="hidden" name="id" value={enrollment?.id} /> : null}
        <div className="form-section-label">Step 1 — Student</div>
        <div className="course-form-grid">
          <label className="full-field">
            Select Existing Student
            <select
              required
              disabled={pending || isEdit || options.students.length === 0}
              value={studentUserId}
              onChange={(event) => setStudentUserId(event.target.value)}
            >
              <option value="">Select student</option>
              {options.students.map((item) => (
                <option key={item.userId} value={item.userId}>
                  {item.name} · {item.number}
                </option>
              ))}
            </select>
            {isEdit ? (
              <span className="provision-password-hint">Student cannot be changed after enrollment is created.</span>
            ) : null}
          </label>
        </div>
        {selectedStudent ? (
          <div className="selection-summary">
            <strong>{selectedStudent.name}</strong>
            <span>
              {selectedStudent.number} · {selectedStudent.email || '—'}
            </span>
          </div>
        ) : null}

        <div className="form-section-label">Step 2 — Program</div>
        <div className="course-form-grid">
          <label className="full-field">
            Program
            <select
              required
              disabled={pending || options.programs.length === 0}
              value={programId}
              onChange={(event) => {
                setProgramId(event.target.value)
                setAcademicYearId('')
                setSemesterId('')
              }}
            >
              <option value="">Select program</option>
              {options.programs.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
          </label>
        </div>
        {selectedProgram ? (
          <div className="selection-summary">
            <strong>{selectedProgram.name}</strong>
            <span>
              {selectedProgram.type} · {selectedProgram.code}
            </span>
          </div>
        ) : null}

        <div className="form-section-label">Step 3 — Academic Placement</div>
        {short ? (
          <div className="short-enrollment-note">
            <BookOpen />
            <span>
              Short Courses use modules, lessons, assessment, and certificate. Academic Year and Semester are not
              required.
            </span>
          </div>
        ) : (
          <div className="course-form-grid">
            <label>
              Academic Year
              <select
                required={!short}
                disabled={pending || !programId || programYears.length === 0}
                value={academicYearId}
                onChange={(event) => {
                  setAcademicYearId(event.target.value)
                  setSemesterId('')
                }}
              >
                <option value="">
                  {!programId
                    ? 'Select a program first'
                    : programYears.length === 0
                      ? 'No academic years for this program'
                      : 'Select academic year'}
                </option>
                {programYears.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Semester
              <select
                disabled={pending || !academicYearId || yearSemesters.length === 0}
                value={semesterId}
                onChange={(event) => setSemesterId(event.target.value)}
              >
                <option value="">
                  {!academicYearId
                    ? 'Select an academic year first'
                    : yearSemesters.length === 0
                      ? 'No semesters (optional)'
                      : 'Select semester (optional)'}
                </option>
                {yearSemesters.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <div className="form-section-label">Step 4 — Enrollment</div>
        <div className="course-form-grid">
          <label>
            Status
            <select
              disabled={pending}
              value={status}
              onChange={(event) => setStatus(event.target.value as Enrollment['status'])}
            >
              <option>Pending</option>
              <option>Active</option>
              <option>Completed</option>
              <option>Rejected</option>
              <option>Suspended</option>
              <option>Withdrawn</option>
            </select>
          </label>
          <label>
            Enrollment Date
            <input
              name="enrollmentDate"
              type="date"
              required
              disabled={pending}
              defaultValue={
                enrollment?.enrollmentDateIso || eatTodayIsoDate()
              }
            />
          </label>
        </div>

        <div className="enrollment-review">
          <strong>Review Enrollment</strong>
          <span>
            Student: {selectedStudent?.name || '—'} · {selectedStudent?.number || '—'}
          </span>
          <span>Program: {selectedProgram?.name || '—'}</span>
          <span>
            {short
              ? 'Short Course enrollment'
              : `${programYears.find((y) => y.id === academicYearId)?.name || '—'} · ${
                  yearSemesters.find((s) => s.id === semesterId)?.name || 'No semester'
                }`}{' '}
            · {status}
          </span>
        </div>

        <div className="modal-actions">
          <button type="button" className="outline-button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Confirm Enrollment'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
