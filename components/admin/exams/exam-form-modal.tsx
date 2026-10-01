'use client'

import { useState } from 'react'

import { Modal } from '@/components/shared/modal'
import { courses } from '@/data/courses'
import { programs } from '@/data/programs'

export function ExamFormModal({ onClose, onSaved }: { onClose: () => void; onSaved: (message: string) => void }) {
  const [program, setProgram] = useState(programs[0].name)
  return (
    <Modal className="exam-form-modal" onClose={onClose} showClose>
      <div className="eyebrow orange-text">Exams & Results</div>
      <h2>Create Exam</h2>
      <div className="form-section-label">Basic Information</div>
      <div className="course-form-grid">
        <label>
          Exam Title
          <input placeholder="e.g. Midterm Examination" />
        </label>
        <label>
          Exam Type
          <select defaultValue="Midterm">
            <option>Quiz</option>
            <option>Midterm</option>
            <option>Final Exam</option>
            <option>Assessment</option>
            <option>Other</option>
          </select>
        </label>
      </div>
      <div className="form-section-label">Academic Information</div>
      <div className="course-form-grid">
        <label className="full-field">
          Program
          <select value={program} onChange={(event) => setProgram(event.target.value)}>
            {programs.map((item) => (
              <option key={item.code}>{item.name}</option>
            ))}
          </select>
        </label>
        <label>
          Course
          <select key={program} defaultValue={courses[0].code}>
            {courses.map((course) => (
              <option key={course.code} value={course.code}>
                {course.name} — {course.code}
              </option>
            ))}
          </select>
        </label>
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
      <div className="form-section-label">Exam Details</div>
      <div className="course-form-grid">
        <label>
          Exam Date
          <input type="date" defaultValue="2026-10-15" />
        </label>
        <label>
          Start Time
          <input type="time" defaultValue="09:00" />
        </label>
        <label>
          Duration
          <select defaultValue="2 Hours">
            <option>60 Minutes</option>
            <option>90 Minutes</option>
            <option>2 Hours</option>
            <option>3 Hours</option>
          </select>
        </label>
        <label>
          Maximum Score
          <input type="number" defaultValue="100" />
        </label>
        <label className="full-field">
          Instructions
          <textarea placeholder="Add instructions for students and invigilators." />
        </label>
      </div>
      <div className="form-section-label">Status</div>
      <div className="course-form-grid">
        <label>
          Status
          <select defaultValue="Draft">
            <option>Draft</option>
            <option>Published</option>
          </select>
        </label>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="outline-button" onClick={() => onSaved('Exam saved as draft.')}>
          Save Draft
        </button>
        <button className="button" onClick={() => onSaved('Exam published successfully.')}>
          Publish Exam
        </button>
      </div>
    </Modal>
  )
}
