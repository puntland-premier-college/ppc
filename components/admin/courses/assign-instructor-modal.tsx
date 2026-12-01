'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { assignCourseInstructor } from '@/lib/admin/course-actions'
import type { CourseMutationResult } from '@/lib/admin/course-mutations'
import type { CourseFormOptions } from '@/lib/admin/courses'
import type { Course } from '@/types'

export type AssignInstructorSaveResult = Extract<CourseMutationResult, { ok: true }>

export function AssignInstructorModal({
  course,
  options,
  onClose,
  onSaved,
}: {
  course: Course
  options: CourseFormOptions
  onClose: () => void
  onSaved: (result: AssignInstructorSaveResult) => void
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const needsSemester = !course.offeringId
  const [programCode, setProgramCode] = useState(course.programId || '')
  const [academicYearId, setAcademicYearId] = useState(course.academicYearId || '')
  const [semesterId, setSemesterId] = useState(course.semesterId || '')

  const selectedProgramId =
    options.programs.find((item) => item.code === programCode)?.id ?? ''

  const programYears = useMemo(
    () => (programCode ? options.academicYears : []),
    [options.academicYears, programCode],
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
    formData.set('code', course.code)

    startTransition(async () => {
      const result = await assignCourseInstructor(formData)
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
      <div className="eyebrow orange-text">Instructor assignment</div>
      <h2>Assign Instructor</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <div className="assignment-summary">
        <strong>
          {course.name} · {course.code}
        </strong>
        <span>
          {course.programName || 'No program offering yet'} · {course.placement}
        </span>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="course-form-grid">
          {needsSemester ? (
            <>
              {options.academicYears.length === 0 || options.semesters.length === 0 ? (
                <Notice tone="error" className="provision-form-notice">
                  No academic years or semesters are configured yet. An administrator must add academic years and
                  semesters for a program before an offering can be created.
                </Notice>
              ) : null}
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
                  aria-label="Program for offering"
                >
                  <option value="">Select program</option>
                  {options.programs.map((item) => (
                    <option key={item.id} value={item.code}>
                      {item.name} ({item.code})
                    </option>
                  ))}
                </select>
                <input type="hidden" name="programId" value={selectedProgramId} />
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
                  aria-label="Academic year for offering"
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
                  required
                  disabled={pending || !academicYearId || yearSemesters.length === 0}
                  value={semesterId}
                  onChange={(event) => setSemesterId(event.target.value)}
                  aria-label="Semester for offering"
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
            </>
          ) : (
            <input type="hidden" name="semesterId" value={course.semesterId || ''} />
          )}
          <label className="full-field">
            Instructor
            <select
              name="instructorUserId"
              required
              disabled={pending}
              defaultValue={course.instructorUserId || ''}
            >
              <option value="">Select instructor</option>
              {options.instructors.map((item) => (
                <option key={item.userId} value={item.userId}>
                  {item.name} · {item.number}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="modal-muted">
          Instructors are assigned through course offerings. Unassign is not supported because offerings require an
          instructor.
        </p>
        <div className="modal-actions">
          <button type="button" className="outline-button" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Assigning…' : 'Assign Instructor'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
