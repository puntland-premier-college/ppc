'use client'

import { Modal } from '@/components/shared/modal'

export function AssignCourseModal({ instructor, onClose, onSaved }: { instructor: string; onClose: () => void; onSaved: () => void }) {
  return (
    <Modal onClose={onClose} showClose>
      <div className="eyebrow orange-text">Teaching assignment</div>
      <h2>Assign Course</h2>
      <div className="course-form-grid">
        <label>
          Instructor
          <input readOnly value={instructor} />
        </label>
        <label>
          Program
          <select defaultValue="Bachelor of Computer Science">
            <option>Bachelor of Computer Science</option>
            <option>Bachelor of Business Administration</option>
          </select>
        </label>
        <label>
          Course
          <select defaultValue="CS101">
            <option value="CS101">Programming Fundamentals — CS101</option>
            <option value="CS204">Data Structures & Algorithms — CS204</option>
            <option value="BUS102">Business Communication — BUS102</option>
          </select>
        </label>
        <label>
          Academic Year
          <select defaultValue="2026">
            <option>2026</option>
            <option>2027</option>
          </select>
        </label>
        <label>
          Semester
          <select defaultValue="Semester 1">
            <option>Semester 1</option>
            <option>Semester 2</option>
          </select>
        </label>
      </div>
      <div className="assignment-summary">
        <strong>Assignment summary</strong>
        <span>{instructor}</span>
        <span>Bachelor of Computer Science · Year 1 — Semester 1</span>
        <span>32 enrolled students</span>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="button" onClick={onSaved}>
          Assign Course
        </button>
      </div>
    </Modal>
  )
}
