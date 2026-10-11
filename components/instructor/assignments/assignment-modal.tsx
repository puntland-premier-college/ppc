'use client'

import { FileText } from 'lucide-react'
import { useState } from 'react'

import { Modal } from '@/components/shared/modal'
import { getSubmissionsForAssignment } from '@/data/assessments'
import { teachingCourses } from '@/data/courses'
import { resolveStudentName } from '@/data/resolve'
import type { Assignment } from '@/types'

export function AssignmentModal({
  assignment,
  type,
  onClose,
  onSaved,
}: {
  assignment: Assignment
  type: 'form' | 'preview' | 'review'
  onClose: () => void
  onSaved: () => void
}) {
  const [score, setScore] = useState('84')
  const submission = getSubmissionsForAssignment(assignment.id)[0]
  const submissionName = submission ? resolveStudentName(submission.studentId) : 'Student'
  return (
    <Modal className="assignment-modal" onClose={onClose} showClose closeOnBackdrop>
      {type === 'preview' ? (
        <>
          <div className="eyebrow orange-text">Student preview</div>
          <h2>{assignment.title}</h2>
          <p className="modal-muted">Due {assignment.due} · Maximum score 100 points</p>
          <div className="preview-course">
            <h3>Instructions</h3>
            <p>
              Analyze the attached business case and prepare a concise recommendation for the leadership team. Submit a PDF or DOCX file
              with your written response.
            </p>
            <strong>Submission requirements</strong>
            <p>File + Text · PDF, DOCX · Maximum 10 MB</p>
            <button className="button" disabled>
              Submission area (prototype)
            </button>
          </div>
        </>
      ) : type === 'review' ? (
        <>
          <div className="eyebrow orange-text">Review submission</div>
          <h2>{submissionName}</h2>
          <p className="modal-muted">
            {submission.studentId} · {assignment.title}
          </p>
          <div className="submission-file">
            <FileText /> business-case-analysis.pdf{' '}
            <button className="outline-button" disabled>
              Download
            </button>
          </div>
          <div className="review-text">
            <strong>Student response</strong>
            <p>My recommendation prioritizes a phased market entry strategy supported by customer research and a measured pilot.</p>
          </div>
          <div className="course-form-grid">
            <label>
              Score / 100
              <input type="number" value={score} onChange={(event) => setScore(event.target.value)} />
            </label>
            <label>
              Grading status
              <select defaultValue="Graded">
                <option>Graded</option>
                <option>Return for revision</option>
              </select>
            </label>
            <label className="full-field">
              Feedback
              <textarea
                placeholder="Write feedback for the student"
                defaultValue="Strong analysis and clear recommendation. Add more evidence in the next submission."
              />
            </label>
            <label className="full-field">
              Private instructor note
              <textarea placeholder="Private note" />
            </label>
          </div>
          <div className="modal-actions">
            <button className="outline-button" onClick={onClose}>
              Return for Revision
            </button>
            <button className="button" onClick={onSaved}>
              Save Grade
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="eyebrow orange-text">Assignment setup</div>
          <h2>Edit Assignment</h2>
          <div className="course-form-grid">
            <label className="full-field">
              Assignment title
              <input defaultValue={assignment.title} />
            </label>
            <label>
              Course
              <select defaultValue={assignment.courseCode}>
                {teachingCourses.map((course) => (
                  <option key={course.code} value={course.code}>
                    {course.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Module
              <select defaultValue="Module 4">
                <option>Module 4</option>
                <option>Module 3</option>
              </select>
            </label>
            <label>
              Lesson
              <select defaultValue="Lesson 2">
                <option>Lesson 2</option>
                <option>Lesson 3</option>
              </select>
            </label>
            <label>
              Submission type
              <select defaultValue="File + Text">
                <option>File Upload</option>
                <option>Text Submission</option>
                <option>File + Text</option>
              </select>
            </label>
            <label className="full-field">
              Description / Instructions
              <textarea defaultValue="Analyze the attached business case and prepare a concise recommendation for the leadership team." />
            </label>
            <label>
              Maximum score
              <input type="number" defaultValue="100" />
            </label>
            <label>
              Passing score
              <input type="number" defaultValue="50" />
            </label>
            <label>
              Available from
              <input type="date" defaultValue="2026-09-15" />
            </label>
            <label>
              Due date
              <input type="date" defaultValue="2026-09-30" />
            </label>
            <label>
              Late submission
              <select defaultValue="Allow with penalty">
                <option>Allow</option>
                <option>Do not allow</option>
                <option>Allow with penalty</option>
              </select>
            </label>
            <label>
              Status
              <select defaultValue={assignment.status}>
                <option>Draft</option>
                <option>Published</option>
                <option>Closed</option>
              </select>
            </label>
          </div>
          <div className="modal-actions">
            <button className="outline-button" onClick={onClose}>
              Cancel
            </button>
            <button className="button" onClick={onSaved}>
              Save Assignment
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
