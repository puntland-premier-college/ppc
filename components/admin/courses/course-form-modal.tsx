'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  COURSE_LANGUAGE_OPTIONS,
  COURSE_LEVEL_OPTIONS,
  COURSE_TYPE_OPTIONS,
  mapCourseLevelLabel,
  mapCourseTypeLabel,
} from '@/lib/admin/course-catalog-fields'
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

  const initialProgram = options.programs.find(
    (item) =>
      item.id === course?.curriculumProgramId ||
      item.code === course?.programId,
  )
  const initialDepartment = options.departments.find(
    (item) => item.id === initialProgram?.departmentId,
  )
  const initialFacultyId = initialDepartment?.facultyId || ''

  const [facultyId, setFacultyId] = useState(initialFacultyId)
  const [departmentId, setDepartmentId] = useState(initialDepartment?.id || '')
  const [programId, setProgramId] = useState(initialProgram?.id || '')
  const [academicYearId, setAcademicYearId] = useState(course?.academicYearId || '')
  const [semesterId, setSemesterId] = useState(course?.semesterId || '')
  const [status, setStatus] = useState<'Active' | 'Inactive' | 'Archived'>(
    course?.status === 'Draft' || course?.status === 'Inactive'
      ? 'Inactive'
      : course?.status === 'Archived'
        ? 'Archived'
        : 'Active',
  )
  const [thumbnailPreview, setThumbnailPreview] = useState(course?.thumbnailUrl || '')

  const departments = useMemo(
    () => options.departments.filter((item) => item.facultyId === facultyId),
    [options.departments, facultyId],
  )
  const programs = useMemo(
    () =>
      options.programs.filter((item) =>
        departmentId ? item.departmentId === departmentId : false,
      ),
    [options.programs, departmentId],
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
      <p className="modal-muted">
        Courses are global catalog records. Assign them to a program curriculum separately from
        optional semester offerings.
      </p>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit} encType="multipart/form-data">
        <div className="form-section-label">Course information</div>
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
            Short Description
            <textarea
              name="shortDescription"
              disabled={pending}
              rows={2}
              defaultValue={course?.shortDescription || ''}
              placeholder="Brief summary for lists and cards"
            />
          </label>
          <label className="full-field">
            Full Description
            <textarea
              name="description"
              disabled={pending}
              rows={4}
              defaultValue={course?.description || ''}
              placeholder="Full course description, outcomes, and approach."
            />
          </label>
          <label>
            Credit Hours
            <input
              name="credits"
              type="number"
              min={1}
              step={1}
              disabled={pending}
              defaultValue={course?.credits != null ? String(course.credits) : '3'}
              placeholder="3"
            />
          </label>
          <label>
            Duration (weeks)
            <input
              name="durationWeeks"
              type="number"
              min={1}
              step={1}
              disabled={pending}
              defaultValue={
                course?.durationWeeks != null ? String(course.durationWeeks) : ''
              }
              placeholder="e.g. 16"
            />
          </label>
          <label>
            Course Level
            <select name="level" disabled={pending} defaultValue={course?.level || ''}>
              <option value="">Select level</option>
              {COURSE_LEVEL_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Course Type
            <select name="courseType" disabled={pending} defaultValue={course?.courseType || ''}>
              <option value="">Select type</option>
              {COURSE_TYPE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Language of Instruction
            <select name="language" disabled={pending} defaultValue={course?.language || 'English'}>
              <option value="">Select language</option>
              {COURSE_LANGUAGE_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select
              name="status"
              disabled={pending}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as 'Active' | 'Inactive' | 'Archived')
              }
            >
              <option>Active</option>
              <option>Inactive</option>
              <option>Archived</option>
            </select>
          </label>
          <label className="full-field">
            Course Thumbnail / Cover Image
            <input
              name="thumbnail"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={pending}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) {
                  setThumbnailPreview(course?.thumbnailUrl || '')
                  return
                }
                setThumbnailPreview(URL.createObjectURL(file))
              }}
            />
            {thumbnailPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnailPreview}
                alt=""
                className="course-thumbnail-preview"
              />
            ) : null}
            <span className="provision-password-hint">
              JPEG, PNG, WebP, or GIF up to 2 MB. Stored in private ppc-storage after the catalog
              migration is applied.
            </span>
          </label>
        </div>

        <div className="form-section-label">Academic relationships</div>
        <p className="modal-muted">
          Faculty → Department → Program assigns the course through program curriculum
          (Required / Optional). This does not put program ownership on the global course row.
        </p>
        <div className="course-form-grid">
          <label>
            Faculty
            <select
              disabled={pending || options.faculties.length === 0}
              value={facultyId}
              onChange={(event) => {
                setFacultyId(event.target.value)
                setDepartmentId('')
                setProgramId('')
                setAcademicYearId('')
                setSemesterId('')
              }}
              aria-label="Faculty"
            >
              <option value="">Select faculty</option>
              {options.faculties.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
          </label>
          <label>
            Department
            <select
              disabled={pending || !facultyId || departments.length === 0}
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value)
                setProgramId('')
                setAcademicYearId('')
                setSemesterId('')
              }}
              aria-label="Department"
            >
              <option value="">
                {!facultyId ? 'Select a faculty first' : 'Select department'}
              </option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
          </label>
          <label className="full-field">
            Program
            <select
              disabled={pending || !departmentId || programs.length === 0}
              value={programId}
              onChange={(event) => {
                setProgramId(event.target.value)
                setAcademicYearId('')
                setSemesterId('')
              }}
              aria-label="Program for curriculum"
            >
              <option value="">
                {!departmentId ? 'Select a department first' : 'Select program (optional)'}
              </option>
              {programs.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
            <input type="hidden" name="programId" value={programId} />
          </label>
          <label>
            Curriculum classification
            <select
              name="curriculumRequired"
              disabled={pending || !programId}
              defaultValue={
                course?.curriculumRequired === false ? 'optional' : 'required'
              }
            >
              <option value="required">Required</option>
              <option value="optional">Optional</option>
            </select>
          </label>
        </div>

        {!isEdit ? (
          <>
            <div className="form-section-label">Course offering (optional)</div>
            <p className="modal-muted">
              Placement creates a course offering (semester + instructor). Leave empty to assign later.
              Both semester and instructor are required together. Program must be selected above.
            </p>
            {!hasAnyYears || !hasAnySemesters ? (
              <Notice tone="error" className="provision-form-notice">
                No academic years or semesters are configured yet. Add academic years and semesters
                before placing a course offering.
              </Notice>
            ) : null}
            <div className="course-form-grid">
              <label>
                Academic Year
                <select
                  disabled={pending || !programId || options.academicYears.length === 0}
                  value={academicYearId}
                  onChange={(event) => {
                    setAcademicYearId(event.target.value)
                    setSemesterId('')
                  }}
                  aria-label="Academic year for placement"
                >
                  <option value="">
                    {!programId ? 'Select a program first' : 'Select academic year'}
                  </option>
                  {options.academicYears.map((item) => (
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
            <div className="form-section-label">Instructor assignment</div>
            <div className="assignment-summary">
              <strong>{course?.instructorName || 'No instructor assigned'}</strong>
              <span>
                {course?.instructorId
                  ? `${course.instructorId} · ${course.placement}`
                  : 'Use Assign Instructor on the course page to create or update an offering.'}
              </span>
            </div>
            {course?.level || course?.courseType ? (
              <p className="modal-muted">
                Catalog: {mapCourseLevelLabel(course?.level)} · {mapCourseTypeLabel(course?.courseType)}
              </p>
            ) : null}
          </>
        )}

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
