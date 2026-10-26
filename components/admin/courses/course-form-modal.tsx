'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createCourse, updateCourse } from '@/lib/admin/course-actions'
import type { CourseMutationResult } from '@/lib/admin/course-mutations'
import type { CourseFormOptions } from '@/lib/admin/courses'
import type { Course } from '@/types'

export type CourseFormSaveResult = Extract<CourseMutationResult, { ok: true }>

export function CourseFormModal({
  course,
  options,
  onClose,
  onSaved,
}: {
  course?: Course
  options: CourseFormOptions
  onClose: () => void
  onSaved: (result: CourseFormSaveResult) => void
}) {
  const isEdit = Boolean(course)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const [programCode, setProgramCode] = useState(course?.programId || '')
  const [academicYearId, setAcademicYearId] = useState(course?.academicYearId || '')
  const [semesterId, setSemesterId] = useState(course?.semesterId || '')

  const programYears = useMemo(
    () =>
      options.academicYears.filter((item) =>
        programCode ? item.programCode === programCode : false,
      ),
    [options.academicYears, programCode],
  )

  const yearSemesters = useMemo(
    () =>
      options.semesters.filter((item) =>
        academicYearId ? item.academicYearId === academicYearId : false,
      ),
    [options.semesters, academicYearId],
  )

  const selectedInstructor = options.instructors.find(
    (item) => item.userId === course?.instructorUserId || item.number === course?.instructorId,
  )

  const hasAnyYears = options.academicYears.length > 0
  const hasAnySemesters = options.semesters.length > 0

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)

    startTransition(async () => {
      const result = isEdit ? await updateCourse(formData) : await createCourse(formData)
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
      className="admin-course-form"
      onClose={pending ? () => undefined : onClose}
      showClose={!pending}
    >
      <div className="eyebrow orange-text">Course management</div>
      <h2>{isEdit ? 'Edit Course' : 'Create Course'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        <div className="form-section-label">Basic Information</div>
        <div className="course-form-grid">
          <label>
            Course Name
            <input
              name="name"
              required
              disabled={pending}
              defaultValue={course?.name}
              placeholder="e.g. Programming Fundamentals"
            />
          </label>
          <label>
            Course Code
            <input
              name="code"
              required={!isEdit}
              readOnly={isEdit}
              disabled={pending}
              defaultValue={course?.code}
              placeholder="e.g. CS101"
              autoCapitalize="characters"
            />
            {isEdit ? (
              <span className="provision-password-hint">Course code cannot be changed after creation.</span>
            ) : null}
          </label>
          <label className="full-field">
            Course Description
            <textarea
              name="description"
              disabled={pending}
              defaultValue={course?.description || ''}
              placeholder="Build practical foundations through guided lessons, assessments, and applied projects."
            />
          </label>
          <label>
            Credits
            <select
              name="credits"
              disabled={pending}
              defaultValue={course?.credits != null ? String(course.credits) : '3'}
            >
              <option value="">—</option>
              <option value="2">2</option>
              <option value="3">3</option>
              <option value="4">4</option>
            </select>
          </label>
          <label>
            Status
            <select name="status" disabled={pending} defaultValue={course?.status || 'Draft'}>
              <option>Draft</option>
              <option>Active</option>
              <option>Archived</option>
            </select>
          </label>
        </div>

        {!isEdit ? (
          <>
            <div className="form-section-label">Academic Placement (optional)</div>
            <p className="modal-muted">
              Placement creates a course offering (semester + instructor). Leave placement empty to assign later.
              Both semester and instructor are required together.
            </p>
            {!hasAnyYears || !hasAnySemesters ? (
              <Notice tone="error" className="provision-form-notice">
                No academic years or semesters are configured yet. An administrator must add academic years and
                semesters for a program before a course can be placed.
              </Notice>
            ) : null}
            <div className="course-form-grid">
              <label className="full-field">
                Program
                <select
                  disabled={pending || options.programs.length === 0}
                  value={programCode}
                  onChange={(event) => {
                    setProgramCode(event.target.value)
                    setAcademicYearId('')
                    setSemesterId('')
                  }}
                  aria-label="Program for placement"
                >
                  <option value="">Select program</option>
                  {options.programs.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name} ({item.code})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Academic Year
                <select
                  disabled={pending || !programCode || programYears.length === 0}
                  value={academicYearId}
                  onChange={(event) => {
                    setAcademicYearId(event.target.value)
                    setSemesterId('')
                  }}
                  aria-label="Academic year for placement"
                >
                  <option value="">
                    {!programCode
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
                  name="semesterId"
                  disabled={pending || !academicYearId || yearSemesters.length === 0}
                  value={semesterId}
                  onChange={(event) => setSemesterId(event.target.value)}
                  aria-label="Semester for placement"
                >
                  <option value="">
                    {!academicYearId
                      ? 'Select an academic year first'
                      : yearSemesters.length === 0
                        ? 'No semesters for this academic year'
                        : 'Select semester'}
                  </option>
                  {yearSemesters.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="full-field">
                Instructor
                <select
                  name="instructorUserId"
                  disabled={pending}
                  defaultValue={selectedInstructor?.userId || ''}
                >
                  <option value="">Assign later</option>
                  {options.instructors.map((item) => (
                    <option key={item.userId} value={item.userId}>
                      {item.name} · {item.number}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        ) : (
          <>
            <div className="form-section-label">Instructor Assignment</div>
            <div className="assignment-summary">
              <strong>{course?.instructorName || 'No instructor assigned'}</strong>
              <span>
                {course?.instructorId
                  ? `${course.instructorId} · ${course.placement}`
                  : 'Use Assign Instructor on the course page to create or update an offering.'}
              </span>
            </div>
          </>
        )}

        <p className="modal-muted">
          Department is not stored on courses in the current database schema and is omitted from this form.
        </p>
        <div className="modal-actions">
          <button type="button" className="outline-button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Course'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
