'use client'

import { useState } from 'react'

import { Modal } from '@/components/shared/modal'
import { departments, programs } from '@/data/programs'
import { resolveInstructorRecord, resolveProgramName } from '@/data/resolve'
import type { Course } from '@/types'

export function CourseFormModal({ course, onClose, onSaved }: { course?: Course; onClose: () => void; onSaved: () => void }) {
  const [program, setProgram] = useState(course ? resolveProgramName(course.programId) : programs[0].name)
  const [year, setYear] = useState('Year 1')
  const instructor = course?.instructorId ? resolveInstructorRecord(course.instructorId) : undefined
  return (
    <Modal className="admin-course-form" onClose={onClose} showClose>
      <div className="eyebrow orange-text">Course management</div>
      <h2>{course ? 'Edit Course' : 'Create Course'}</h2>
      <div className="form-section-label">Basic Information</div>
      <div className="course-form-grid">
        <label>
          Course Name
          <input defaultValue={course?.name} placeholder="e.g. Programming Fundamentals" />
        </label>
        <label>
          Course Code
          <input defaultValue={course?.code} placeholder="e.g. CS101" />
        </label>
        <label className="full-field">
          Course Description
          <textarea defaultValue="Build practical foundations through guided lessons, assessments, and applied projects." />
        </label>
        <label>
          Department
          <select defaultValue={course?.department || departments[0]}>
            {departments.map((department) => (
              <option key={department}>{department}</option>
            ))}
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
        <label>
          Status
          <select defaultValue={course?.status || 'Draft'}>
            <option>Draft</option>
            <option>Active</option>
            <option>Archived</option>
          </select>
        </label>
      </div>
      <div className="form-section-label">Academic Placement</div>
      <div className="course-form-grid">
        <label className="full-field">
          Program
          <select
            value={program}
            onChange={(event) => {
              setProgram(event.target.value)
              setYear('Year 1')
            }}
          >
            {programs.map((item) => (
              <option key={item.code}>{item.name}</option>
            ))}
          </select>
        </label>
        <label>
          Academic Year
          <select value={year} onChange={(event) => setYear(event.target.value)}>
            <option>Year 1</option>
            <option>Year 2</option>
            <option>Year 3</option>
            <option>Year 4</option>
          </select>
        </label>
        <label>
          Semester
          <select key={program + year} defaultValue="Semester 1">
            <option>Semester 1</option>
            <option>Semester 2</option>
          </select>
        </label>
      </div>
      <div className="form-section-label">Instructor Assignment</div>
      <div className="assignment-summary">
        <strong>{instructor?.name || 'No instructor assigned'}</strong>
        <span>
          {instructor
            ? `${instructor.id} · ${instructor.department} · ${instructor.courses} assigned courses`
            : 'Assign an instructor after creating this course.'}
        </span>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="button" onClick={onSaved}>
          {course ? 'Save Changes' : 'Create Course'}
        </button>
      </div>
    </Modal>
  )
}
