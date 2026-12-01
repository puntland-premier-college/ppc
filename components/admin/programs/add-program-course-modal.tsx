'use client'

import { useState, useTransition } from 'react'

import { Modal } from '@/components/shared/modal'
import { addProgramCourse } from '@/lib/admin/program-course-actions'

export function AddProgramCourseModal({
  programId,
  catalog,
  onClose,
  onSaved,
}: {
  programId: string
  catalog: Array<{ id: string; code: string; title: string }>
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [pending, startTransition] = useTransition()
  const [courseId, setCourseId] = useState(catalog[0]?.id ?? '')
  const [isRequired, setIsRequired] = useState(true)
  const [error, setError] = useState<string | null>(null)

  function handleSave() {
    if (!courseId) {
      setError('Select a course from the catalog.')
      return
    }
    const formData = new FormData()
    formData.set('programId', programId)
    formData.set('courseId', courseId)
    formData.set('isRequired', isRequired ? 'true' : 'false')
    formData.set('sortOrder', '0')

    startTransition(async () => {
      const result = await addProgramCourse(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      onSaved(result.message)
    })
  }

  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">Program curriculum</div>
      <h2>Add Course to Program</h2>
      <p className="modal-muted">
        Assign an existing catalog course to this program. This does not create a semester offering.
      </p>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="course-form-grid">
        <label className="full-field">
          Course
          <select
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
            disabled={pending || catalog.length === 0}
            aria-label="Select course"
          >
            {catalog.length === 0 ? (
              <option value="">No available catalog courses</option>
            ) : (
              catalog.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} — {course.title}
                </option>
              ))
            )}
          </select>
        </label>
        <label>
          Classification
          <select
            value={isRequired ? 'required' : 'elective'}
            onChange={(event) => setIsRequired(event.target.value === 'required')}
            disabled={pending}
            aria-label="Required or elective"
          >
            <option value="required">Required</option>
            <option value="elective">Elective</option>
          </select>
        </label>
      </div>
      <div className="modal-actions">
        <button className="outline-button" type="button" disabled={pending} onClick={onClose}>
          Cancel
        </button>
        <button
          className="button"
          type="button"
          disabled={pending || catalog.length === 0}
          onClick={handleSave}
        >
          {pending ? 'Adding…' : 'Add Course'}
        </button>
      </div>
    </Modal>
  )
}
