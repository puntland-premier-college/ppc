'use client'

import { Modal } from '@/components/shared/modal'
import { getExam } from '@/data/assessments'
import { resolveExamResult } from '@/data/resolve'
import type { ExamResult } from '@/types'

export function ResultEditorModal({
  result,
  onClose,
  onSaved,
}: {
  result: ExamResult
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const resolved = resolveExamResult(result, getExam(result.examId))
  return (
    <Modal className="result-editor-modal" onClose={onClose} showClose>
      <div className="eyebrow orange-text">Result management</div>
      <h2>Edit Student Result</h2>
      <div className="selection-summary">
        <strong>{resolved.studentName}</strong>
        <span>
          {result.studentId} · {resolved.programName}
        </span>
        <span>
          {resolved.courseName} · {resolved.examTitle}
        </span>
      </div>
      <div className="form-section-label">Exam Information</div>
      <div className="course-form-grid">
        <label>
          Exam Date
          <input readOnly value="Oct 15, 2026" />
        </label>
        <label>
          Maximum Score
          <input readOnly value="100" />
        </label>
      </div>
      <div className="form-section-label">Result</div>
      <div className="course-form-grid">
        <label>
          Score
          <input defaultValue={result.score === '—' ? '' : result.score.split(' ')[0]} placeholder="e.g. 82" />
        </label>
        <label>
          Grade
          <select defaultValue={result.grade === '—' ? 'A' : result.grade}>
            <option>A</option>
            <option>B+</option>
            <option>B</option>
            <option>C+</option>
            <option>C</option>
            <option>D</option>
            <option>F</option>
          </select>
        </label>
        <label>
          Status
          <select defaultValue={result.status}>
            <option>Pending</option>
            <option>Graded</option>
            <option>Published</option>
          </select>
        </label>
        <label className="full-field">
          Remarks
          <textarea placeholder="Add remarks for this result." />
        </label>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="outline-button" onClick={() => onSaved('Result saved successfully.')}>
          Save Result
        </button>
        <button className="button" onClick={() => onSaved('Result published successfully.')}>
          Publish Result
        </button>
      </div>
    </Modal>
  )
}
