'use client'

import { Modal } from '@/components/shared/modal'

export function AddProgramCourseModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  return (
    <Modal onClose={onClose} showClose>
      <div className="eyebrow orange-text">Academic structure</div>
      <h2>Add Course</h2>
      <p className="modal-muted">Assign an existing course to this semester.</p>
      <div className="course-form-grid">
        <label className="full-field">
          Course
          <select defaultValue="CS101">
            <option value="CS101">Programming Fundamentals — CS101</option>
            <option value="CS201">Data Structures — CS201</option>
            <option value="CS301">Database Systems — CS301</option>
            <option value="CS202">Computer Architecture — CS202</option>
          </select>
        </label>
        <label>
          Instructor
          <select defaultValue="Dr. Ahmed Mohamed">
            <option>Dr. Ahmed Mohamed</option>
            <option>Dr. Leah Kamau</option>
            <option>Dr. David Ochieng</option>
          </select>
        </label>
        <label>
          Credits
          <select defaultValue="3">
            <option>2</option>
            <option>3</option>
            <option>4</option>
          </select>
        </label>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="button" onClick={onSaved}>
          Add Course
        </button>
      </div>
    </Modal>
  )
}
