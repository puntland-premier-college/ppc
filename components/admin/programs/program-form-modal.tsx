'use client'

import { Modal } from '@/components/shared/modal'

export function ProgramFormModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  return (
    <Modal className="program-form-modal" onClose={onClose} showClose>
      <div className="eyebrow orange-text">Program management</div>
      <h2>Create Program</h2>
      <div className="form-section-label">Basic Information</div>
      <div className="course-form-grid">
        <label>
          Program Name
          <input placeholder="e.g. Bachelor of Computer Science" />
        </label>
        <label>
          Program Code
          <input placeholder="e.g. BCS" />
        </label>
        <label>
          Program Type
          <select defaultValue="Bachelor Degree">
            <option>Bachelor Degree</option>
            <option>Diploma</option>
            <option>Short Course</option>
          </select>
        </label>
        <label>
          Department
          <select defaultValue="Computer Science">
            <option>Computer Science</option>
            <option>Business</option>
            <option>Creative Arts</option>
            <option>Accounting</option>
          </select>
        </label>
        <label className="full-field">
          Description
          <textarea placeholder="Describe the program and its learning outcomes." />
        </label>
        <label>
          Duration
          <input placeholder="e.g. 4 Years" />
        </label>
        <label>
          Status
          <select defaultValue="Draft">
            <option>Draft</option>
            <option>Active</option>
            <option>Archived</option>
          </select>
        </label>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="button" onClick={onSaved}>
          Create Program
        </button>
      </div>
    </Modal>
  )
}
