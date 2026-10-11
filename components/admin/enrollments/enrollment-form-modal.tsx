'use client'

import { BookOpen } from 'lucide-react'
import { useState } from 'react'

import { Modal } from '@/components/shared/modal'
import { getProgram, programs } from '@/data/programs'
import { students } from '@/data/students'

export function EnrollmentFormModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [student, setStudent] = useState(students[0].id)
  const [program, setProgram] = useState(programs[0].code)
  const [status, setStatus] = useState('Pending')
  const selected = students.find((item) => item.id === student) || students[0]
  const selectedProgram = getProgram(program)
  const short = selectedProgram?.type === 'Short Course'
  return (
    <Modal className="enrollment-form-modal" onClose={onClose} showClose>
      <div className="eyebrow orange-text">Enrollment management</div>
      <h2>New Enrollment</h2>
      <div className="form-section-label">Step 1 — Student</div>
      <div className="course-form-grid">
        <label className="full-field">
          Select Existing Student
          <select value={student} onChange={(event) => setStudent(event.target.value)}>
            {students.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.id}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="selection-summary">
        <strong>{selected.name}</strong>
        <span>
          {selected.id} · {selected.email}
        </span>
      </div>
      <div className="form-section-label">Step 2 — Program</div>
      <div className="course-form-grid">
        <label className="full-field">
          Program
          <select value={program} onChange={(event) => setProgram(event.target.value)}>
            {programs.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="selection-summary">
        <strong>{selectedProgram?.name ?? program}</strong>
        <span>{selectedProgram && `${selectedProgram.type} · ${selectedProgram.department} · ${selectedProgram.duration}`}</span>
      </div>
      <div className="form-section-label">Step 3 — Academic Placement</div>
      {short ? (
        <div className="short-enrollment-note">
          <BookOpen />
          <span>Short Courses use modules, lessons, assessment, and certificate. Academic Year and Semester are not required.</span>
        </div>
      ) : (
        <div className="course-form-grid">
          <label>
            Academic Year
            <select defaultValue="Year 1">
              <option>Year 1</option>
              <option>Year 2</option>
              <option>Year 3</option>
              <option>Year 4</option>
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
      )}
      <div className="form-section-label">Step 4 — Enrollment</div>
      <div className="course-form-grid">
        <label>
          Status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option>Pending</option>
            <option>Active</option>
          </select>
        </label>
        <label>
          Enrollment Date
          <input type="date" defaultValue="2026-09-28" />
        </label>
      </div>
      <div className="enrollment-review">
        <strong>Review Enrollment</strong>
        <span>
          Student: {selected.name} · {selected.id}
        </span>
        <span>Program: {program}</span>
        <span>
          {short ? 'Short Course enrollment' : 'Year 1 · Semester 1'} · {status}
        </span>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Back
        </button>
        <button className="button" onClick={onSaved}>
          Confirm Enrollment
        </button>
      </div>
    </Modal>
  )
}
