'use client'

import { ExternalLink, Link2, Video } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { LiveClassFormModal } from '@/components/instructor/live-classes/live-class-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { resolveCourseName, resolveStudentName } from '@/data/resolve'
import { getAttendanceForLiveClass } from '@/data/schedule'
import { formatLongDate, getInitials, toStatusClass } from '@/lib/format'
import type { LiveClass } from '@/types'

export function InstructorLiveClassDetails({ liveClass }: { liveClass: LiveClass }) {
  const [modal, setModal] = useState<'form' | 'cancel' | null>(null)
  const [cancelled, setCancelled] = useState(false)
  const [scheduled, setScheduled] = useState(false)
  const [startTime, endTime] = liveClass.time.split(' — ')
  const status = cancelled ? 'Cancelled' : liveClass.status
  const courseName = resolveCourseName(liveClass.courseCode)
  const attendanceRecords = getAttendanceForLiveClass(liveClass.id)
  return (
    <>
      <section className="dashboard-content live-details-page">
        <Link className="back-course-link" href="/instructor/live-classes">
          ← Back to Live Classes
        </Link>
        <PageHeader
          className="live-header"
          as="header"
          eyebrow={`${courseName} · Live class`}
          title={liveClass.title}
          description={`Scheduled class · ${liveClass.date}`}
        >
          <div className="live-detail-actions">
            <button className="outline-button" onClick={() => setModal('form')}>
              Edit Class
            </button>
            <button className="outline-button" onClick={() => setModal('cancel')}>
              Cancel Class
            </button>
            <button className="button" onClick={() => setModal('form')}>
              Join Class <Video />
            </button>
          </div>
        </PageHeader>
        <div className="live-overview">
          <div>
            <span>Status</span>
            <strong className={`live-status ${toStatusClass(status)}`}>{status}</strong>
          </div>
          <div>
            <span>Course</span>
            <strong>{courseName}</strong>
          </div>
          <div>
            <span>Date</span>
            <strong>{liveClass.date}</strong>
          </div>
          <div>
            <span>Time</span>
            <strong>{liveClass.time}</strong>
          </div>
          <div>
            <span>Students</span>
            <strong>{liveClass.students} enrolled</strong>
          </div>
        </div>
        {cancelled && <Notice>This class has been cancelled in the prototype.</Notice>}
        {scheduled && <Notice>Live class scheduled successfully.</Notice>}
        <div className="live-detail-grid">
          <div>
            <section className="live-detail-panel">
              <div className="eyebrow">Class information</div>
              <h2>{liveClass.title}</h2>
              <p>Build a practical foundation in variables, data types, and writing your first lines of code.</p>
              <div className="meet-link-card">
                <div>
                  <span>Google Meet</span>
                  <strong>{liveClass.meet}</strong>
                  <small>Students enrolled in this course will be able to join this class from their learning dashboard.</small>
                </div>
                <div>
                  <button className="outline-button" onClick={() => navigator.clipboard?.writeText(liveClass.meet)}>
                    <Link2 /> Copy Link
                  </button>
                  <button className="button" onClick={() => window.open(liveClass.meet, '_blank')}>
                    <ExternalLink /> Open Meet
                  </button>
                </div>
              </div>
            </section>
            <section className="live-detail-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Attendance</div>
                  <h2>Students</h2>
                </div>
                <span className="results-count">{liveClass.students} enrolled</span>
              </div>
              <div className="attendance-list">
                {attendanceRecords.map((item) => (
                  <div className="attendance-row" key={item.studentId}>
                    <span className="submission-avatar">{getInitials(resolveStudentName(item.studentId))}</span>
                    <div>
                      <strong>{resolveStudentName(item.studentId)}</strong>
                      <span>{item.studentId}</span>
                    </div>
                    <StatusBadge variant="attendance-status" status={item.status} />
                  </div>
                ))}
              </div>
            </section>
          </div>
          <aside>
            <section className="live-detail-panel schedule-info">
              <div className="eyebrow">Class schedule</div>
              <h2>Session details</h2>
              <div>
                <span>Date</span>
                <strong>{formatLongDate(liveClass.date)}</strong>
              </div>
              <div>
                <span>Start time</span>
                <strong>{startTime}</strong>
              </div>
              <div>
                <span>End time</span>
                <strong>{endTime}</strong>
              </div>
              <div>
                <span>Duration</span>
                <strong>60 minutes</strong>
              </div>
            </section>
          </aside>
        </div>
      </section>
      {modal === 'form' && (
        <LiveClassFormModal
          liveClass={liveClass}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null)
            setScheduled(true)
          }}
        />
      )}
      {modal === 'cancel' && (
        <Modal className="cancel-modal" onClose={() => setModal(null)}>
          <div className="eyebrow orange-text">Cancel live class</div>
          <h2>Cancel this live class?</h2>
          <p className="modal-muted">Students will no longer see this class as an upcoming session.</p>
          <div className="modal-actions">
            <button className="outline-button" onClick={() => setModal(null)}>
              Keep Class
            </button>
            <button
              className="button danger-button"
              onClick={() => {
                setCancelled(true)
                setModal(null)
              }}
            >
              Confirm Cancellation
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
