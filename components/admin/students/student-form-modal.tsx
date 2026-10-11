'use client'

import { Modal } from '@/components/shared/modal'
import { programs } from '@/data/programs'
import { resolveProgramName } from '@/data/resolve'
import type { Student } from '@/types'

export function StudentFormModal({ student, onClose, onSaved }: { student?: Student; onClose: () => void; onSaved: () => void }) {
  return (
    <Modal className="admin-student-form" onClose={onClose} showClose>
      <div className="eyebrow orange-text">{student ? 'Student management' : 'New student'}</div>
      <h2>{student ? 'Edit Student' : 'Add Student'}</h2>
      <div className="form-section-label">Personal Information</div>
      <div className="course-form-grid">
        <label>
          First Name
          <input defaultValue={student?.name.split(' ')[0]} />
        </label>
        <label>
          Last Name
          <input defaultValue={student?.name.split(' ').slice(1).join(' ')} />
        </label>
        <label>
          Email
          <input type="email" defaultValue={student?.email} />
        </label>
        <label>
          Phone
          <input defaultValue={student?.phone} />
        </label>
        <label>
          Date of Birth
          <input type="date" defaultValue="2002-04-14" />
        </label>
        <label>
          Gender
          <select defaultValue="Female">
            <option>Female</option>
            <option>Male</option>
            <option>Prefer not to say</option>
          </select>
        </label>
        <label>
          City / Country
          <input defaultValue="Nairobi, Kenya" />
        </label>
      </div>
      <div className="form-section-label">Academic Information</div>
      <div className="course-form-grid">
        <label>
          Student ID
          <input defaultValue={student?.id || 'PPC-2026-060'} />
        </label>
        <label>
          Program
          <select defaultValue={student ? resolveProgramName(student.programId) : programs[0].name}>
            {programs.map((item) => (
              <option key={item.name}>{item.name}</option>
            ))}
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
          Enrollment Status
          <select defaultValue={student?.enrollment || 'Enrolled'}>
            <option>Enrolled</option>
            <option>Not Enrolled</option>
          </select>
        </label>
      </div>
      <div className="form-section-label">Account</div>
      <div className="course-form-grid">
        <label>
          Account Status
          <select defaultValue={student?.status || 'Active'}>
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
          {student ? 'Save Changes' : 'Add Student'}
        </button>
      </div>
    </Modal>
  )
}
