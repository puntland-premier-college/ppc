'use client'

import { ExternalLink, Link2, Video } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { LiveClassFormModal } from '@/components/instructor/live-classes/live-class-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { cancelLiveClass, upsertAttendance } from '@/lib/live-classes/actions'
import { formatLiveClassTime } from '@/lib/live-classes/format'
import { getInitials, toStatusClass } from '@/lib/format'
import type {
  LiveClassAttendanceRow,
  LiveClassDetail,
  LiveClassOfferingOption,
} from '@/types/live-class-live'

export function InstructorLiveClassDetails({
  liveClass,
  roster,
  offerings,
}: {
  liveClass: LiveClassDetail
  roster: LiveClassAttendanceRow[]
  offerings: LiveClassOfferingOption[]
}) {
  const router = useRouter()
  const [modal, setModal] = useState<'form' | 'cancel' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const onCancel = () => {
    const formData = new FormData()
    formData.set('liveClassId', liveClass.id)
    startTransition(async () => {
      setError(null)
      const result = await cancelLiveClass(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setNotice(result.message)
      setModal(null)
      router.refresh()
    })
  }

  const onAttendanceChange = (studentUserId: string, status: string) => {
    const formData = new FormData()
    formData.set('liveClassId', liveClass.id)
    formData.set('studentUserId', studentUserId)
    formData.set('status', status)
    startTransition(async () => {
      setError(null)
      const result = await upsertAttendance(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setNotice(result.message)
      router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content live-details-page">
        <Link className="back-course-link" href="/instructor/live-classes">
          ← Back to Live Classes
        </Link>
        <PageHeader
          className="live-header"
          as="header"
          eyebrow={`${liveClass.courseCode} · Live class`}
          title={liveClass.title}
          description={`Scheduled class · ${liveClass.scheduledDateLabel}`}
        >
          <div className="live-detail-actions">
            <button type="button" className="outline-button" onClick={() => setModal('form')}>
              Edit Class
            </button>
            <button
              type="button"
              className="outline-button"
              onClick={() => setModal('cancel')}
              disabled={liveClass.status === 'cancelled' || pending}
            >
              Cancel Class
            </button>
            {liveClass.meetUrl ? (
              <a
                className="button"
                href={liveClass.meetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Join Class <Video />
              </a>
            ) : (
              <button type="button" className="button" disabled title="Add a meeting link to join">
                Join Class <Video />
              </button>
            )}
          </div>
        </PageHeader>

        {error ? <Notice tone="error">{error}</Notice> : null}
        {notice ? <Notice tone="success">{notice}</Notice> : null}

        <div className="live-overview">
          <div>
            <span>Status</span>
            <strong className={`live-status ${toStatusClass(liveClass.statusLabel)}`}>
              {liveClass.statusLabel}
            </strong>
          </div>
          <div>
            <span>Course</span>
            <strong>
              {liveClass.courseCode} — {liveClass.courseName}
            </strong>
          </div>
          <div>
            <span>Date</span>
            <strong>{liveClass.scheduledDateLabel}</strong>
          </div>
          <div>
            <span>Time</span>
            <strong>{liveClass.timeLabel}</strong>
          </div>
          <div>
            <span>Students</span>
            <strong>{liveClass.studentCount} enrolled</strong>
          </div>
        </div>

        <div className="live-detail-grid">
          <div>
            <section className="live-detail-panel">
              <div className="eyebrow">Class information</div>
              <h2>{liveClass.title}</h2>
              <p>
                Live session for {liveClass.courseCode}. Meeting links are optional and are not
                validated against an external provider.
              </p>
              {liveClass.meetUrl ? (
                <div className="meet-link-card">
                  <div>
                    <span>Meeting link</span>
                    <strong>{liveClass.meetUrl}</strong>
                    <small>
                      Students enrolled in this offering can join from their calendar when the class
                      is scheduled or live.
                    </small>
                  </div>
                  <div>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => navigator.clipboard?.writeText(liveClass.meetUrl!)}
                    >
                      <Link2 /> Copy Link
                    </button>
                    <button
                      type="button"
                      className="button"
                      onClick={() => window.open(liveClass.meetUrl!, '_blank')}
                    >
                      <ExternalLink /> Open Meet
                    </button>
                  </div>
                </div>
              ) : (
                <p className="modal-muted">No meeting link has been added yet.</p>
              )}
            </section>

            <section className="live-detail-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Attendance</div>
                  <h2>Students</h2>
                </div>
                <span className="results-count">{roster.length} enrolled</span>
              </div>
              <div className="attendance-list">
                {roster.length === 0 ? (
                  <p className="modal-muted">No enrolled students on this offering yet.</p>
                ) : (
                  roster.map((item) => (
                    <div className="attendance-row" key={item.studentUserId}>
                      <span className="submission-avatar">
                        {getInitials(item.studentName)}
                      </span>
                      <div>
                        <strong>{item.studentName}</strong>
                        <span>{item.studentNumber ?? item.studentUserId}</span>
                      </div>
                      <StatusBadge
                        variant="attendance-status"
                        status={item.statusLabel}
                      />
                      <select
                        aria-label={`Attendance for ${item.studentName}`}
                        value={item.status === 'pending' ? '' : item.status}
                        disabled={pending}
                        onChange={(event) => {
                          if (!event.target.value) return
                          onAttendanceChange(item.studentUserId, event.target.value)
                        }}
                      >
                        <option value="" disabled>
                          Mark…
                        </option>
                        <option value="present">Present</option>
                        <option value="absent">Absent</option>
                        <option value="late">Late</option>
                        <option value="excused">Excused</option>
                      </select>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          <aside>
            <section className="live-detail-panel schedule-info">
              <div className="eyebrow">Class schedule</div>
              <h2>Session details</h2>
              <div>
                <span>Date</span>
                <strong>{liveClass.scheduledDateLabel}</strong>
              </div>
              <div>
                <span>Start time</span>
                <strong>{formatLiveClassTime(liveClass.startTime)}</strong>
              </div>
              <div>
                <span>End time</span>
                <strong>
                  {liveClass.endTime ? formatLiveClassTime(liveClass.endTime) : '—'}
                </strong>
              </div>
              <div>
                <span>Duration</span>
                <strong>
                  {liveClass.durationMinutes != null
                    ? `${liveClass.durationMinutes} minutes`
                    : '—'}
                </strong>
              </div>
            </section>
          </aside>
        </div>
      </section>

      {modal === 'form' ? (
        <LiveClassFormModal
          mode="edit"
          offerings={offerings}
          liveClass={liveClass}
          onClose={() => setModal(null)}
        />
      ) : null}

      {modal === 'cancel' ? (
        <Modal className="cancel-modal" onClose={() => setModal(null)} showClose closeOnBackdrop>
          <div className="eyebrow orange-text">Cancel live class</div>
          <h2>Cancel this live class?</h2>
          <p className="modal-muted">
            Students will no longer see this class as an upcoming session.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="outline-button"
              onClick={() => setModal(null)}
              disabled={pending}
            >
              Keep Class
            </button>
            <button
              type="button"
              className="button danger-button"
              onClick={onCancel}
              disabled={pending}
            >
              {pending ? 'Cancelling…' : 'Confirm Cancellation'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}
