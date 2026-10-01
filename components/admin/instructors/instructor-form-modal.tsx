'use client'

import { Modal } from '@/components/shared/modal'
import type { Instructor } from '@/types'

export function InstructorFormModal({
  instructor,
  onClose,
  onSaved,
}: {
  instructor?: Instructor
  onClose: () => void
  onSaved: () => void
}) {
  return (
    <Modal className="admin-instructor-form" onClose={onClose} showClose>
      <div className="eyebrow orange-text">{instructor ? 'Instructor management' : 'New instructor'}</div>
      <h2>{instructor ? 'Edit Instructor' : 'Add Instructor'}</h2>
      <div className="form-section-label">Personal Information</div>
      <div className="course-form-grid">
        <label>
          First Name
          <input defaultValue={instructor?.name.split(' ')[0]} />
        </label>
        <label>
          Last Name
          <input defaultValue={instructor?.name.split(' ').slice(1).join(' ')} />
        </label>
        <label>
          Email
          <input type="email" defaultValue={instructor?.email} />
        </label>
        <label>
          Phone
          <input defaultValue={instructor?.phone} />
        </label>
        <label>
          Date of Birth
          <input type="date" defaultValue="1988-03-14" />
        </label>
        <label>
          City / Country
          <input defaultValue={instructor?.city || 'Nairobi, Kenya'} />
        </label>
      </div>
      <div className="form-section-label">Professional Information</div>
      <div className="course-form-grid">
        <label>
          Instructor ID
          <input readOnly defaultValue={instructor?.id || 'INS-2026-040'} />
        </label>
        <label>
          Professional Title
          <input defaultValue={instructor?.title || 'Instructor'} />
        </label>
        <label>
          Department
          <select defaultValue={instructor?.department || 'Computer Science'}>
            <option>Computer Science</option>
            <option>Business</option>
            <option>Accounting</option>
            <option>Languages</option>
          </select>
        </label>
        <label>
          Specialization
          <input defaultValue={instructor?.specialization} />
        </label>
        <label>
          Years of Experience
          <input type="number" defaultValue={instructor?.experience || 5} min="0" />
        </label>
        <label className="full-field">
          Bio
          <textarea defaultValue="Passionate educator helping students build practical skills through applied learning." />
        </label>
      </div>
      <div className="form-section-label">Account</div>
      <div className="course-form-grid">
        <label>
          Account Status
          <select defaultValue={instructor?.status || 'Pending'}>
            <option>Active</option>
            <option>Pending</option>
            <option>Suspended</option>
          </select>
        </label>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="button" onClick={onSaved}>
          {instructor ? 'Save Changes' : 'Add Instructor'}
        </button>
      </div>
    </Modal>
  )
}
