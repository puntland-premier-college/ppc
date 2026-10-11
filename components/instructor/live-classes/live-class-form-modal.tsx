'use client'

import { Modal } from '@/components/shared/modal'
import { teachingCourses } from '@/data/courses'
import { toIsoDate } from '@/lib/format'

import type { LiveClass } from '@/types'

export function LiveClassFormModal({ liveClass, onClose, onSaved }: { liveClass: LiveClass; onClose: () => void; onSaved: () => void }) {
  return (
    <Modal className="live-modal" onClose={onClose} showClose closeOnBackdrop>
      <div className="eyebrow orange-text">Live class schedule</div>
      <h2>Schedule Live Class</h2>
      <div className="course-form-grid">
        <label>
          Course
          <select defaultValue={liveClass.courseCode}>
            {teachingCourses.map((course) => (
              <option key={course.code} value={course.code}>
                {course.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select defaultValue="Scheduled">
            <option>Draft</option>
            <option>Scheduled</option>
          </select>
        </label>
        <label className="full-field">
          Class title
          <input defaultValue={liveClass.title} />
        </label>
        <label>
          Date
          <input type="date" defaultValue={toIsoDate(liveClass.date)} />
        </label>
        <label>
          Start time
          <input type="time" defaultValue="10:00" />
        </label>
        <label>
          End time
          <input type="time" defaultValue="11:00" />
        </label>
        <label>
          Google Meet link
          <input defaultValue={liveClass.meet} />
          <small>
            Use a Google Meet URL. Students enrolled in this course will be able to join this class from their learning dashboard.
          </small>
        </label>
        <label className="full-field">
          Description
          <textarea defaultValue="Build a practical foundation in variables, data types, and writing your first lines of code." />
        </label>
      </div>
      <div className="modal-actions">
        <button className="outline-button" onClick={onClose}>
          Cancel
        </button>
        <button className="button" onClick={onSaved}>
          Schedule Class
        </button>
      </div>
    </Modal>
  )
}
