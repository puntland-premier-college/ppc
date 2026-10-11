'use client'

import { Modal } from '@/components/shared/modal'
import { instructors } from '@/data/instructors'
import { resolveProgramName } from '@/data/resolve'
import type { Course } from '@/types'

export function AssignInstructorModal({ course, onClose, onSaved }: { course: Course; onClose: () => void; onSaved: () => void }) {
  return (
    <Modal onClose={onClose} showClose>
      <div className="eyebrow orange-text">Instructor assignment</div>
      <h2>Assign Instructor</h2>
      <div className="assignment-summary">
        <strong>
          {course.name} · {course.code}
        </strong>
        <span>
          {resolveProgramName(course.programId)} · {course.placement}
        </span>
      </div>
      <div className="course-form-grid">
        <label className="full-field">
          Instructor
          <select defaultValue={course.instructorId}>
            <option value="">Unassigned</option>
            {instructors
              .filter((instructor) => instructor.status !== 'Suspended')
              .map((instructor) => (
                <option key={instructor.id} value={instructor.id}>
                  {instructor.name} · {instructor.id}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="button" onClick={onSaved}>
          Assign Instructor
        </button>
      </div>
    </Modal>
  )
}
