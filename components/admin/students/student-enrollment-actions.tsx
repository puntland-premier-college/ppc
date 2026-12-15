'use client'

import { ArrowRightCircle, GraduationCap, RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  changeStudentEnrollmentStatus,
  enrollStudentInProgram,
  moveStudentToSemester,
} from '@/lib/admin/student-enrollment-actions'

const STATUS_CHOICES = [
  ['Active', 'Studying normally.'],
  ['Suspended', 'Temporarily paused; can be reactivated.'],
  ['Completed', 'Finished this semester or the program.'],
  ['Withdrawn', 'Left the program.'],
] as const

const DB_TO_CHOICE: Record<string, string> = {
  active: 'Active',
  suspended: 'Suspended',
  completed: 'Completed',
  withdrawn: 'Withdrawn',
}

/** "Change status" and "Move to next semester" for the student's current enrollment. */
export function StudentEnrollmentActions({
  studentUserId,
  enrollment,
  semesterOptions,
  suggestedNextSemesterId,
  programOptions,
  suggestedProgramId,
  disabled,
}: {
  studentUserId: string
  enrollment: { id: string; status: string; semesterId: string } | null
  semesterOptions: Array<{ id: string; label: string }>
  suggestedNextSemesterId: string | null
  programOptions: Array<{ id: string; label: string }>
  suggestedProgramId: string | null
  disabled?: boolean
}) {
  const router = useRouter()
  const [dialog, setDialog] = useState<null | 'status' | 'move'>(null)
  const [status, setStatus] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, startTransition] = useTransition()

  // No current (active/pending) enrollment: offer to enroll the student in a programme semester.
  if (!enrollment || !['active', 'pending'].includes(enrollment.status)) {
    return (
      <EnrollStudent
        studentUserId={studentUserId}
        hasPast={Boolean(enrollment)}
        semesterOptions={semesterOptions}
        programOptions={programOptions}
        suggestedProgramId={suggestedProgramId}
        suggestedSemesterId={enrollment ? suggestedNextSemesterId : null}
        disabled={disabled}
      />
    )
  }
  const current = enrollment

  function open(next: 'status' | 'move') {
    setError('')
    setNotice('')
    setStatus(DB_TO_CHOICE[current.status] ?? 'Active')
    setSemesterId(suggestedNextSemesterId ?? '')
    setDialog(next)
  }

  function run(action: () => Promise<{ ok: boolean; message: string }>) {
    setError('')
    startTransition(async () => {
      const result = await action()
      if (!result.ok) {
        setError(result.message)
        return
      }
      setDialog(null)
      setNotice(result.message)
      router.refresh()
    })
  }

  const choices = semesterOptions.filter((option) => option.id !== current.semesterId)

  return (
    <div className="student-enrollment-actions">
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      <div className="student-enrollment-buttons">
        <button type="button" className="outline-button lifecycle-button" onClick={() => open('status')} disabled={disabled}>
          <RefreshCw aria-hidden="true" /> Change status
        </button>
        <button
          type="button"
          className="button lifecycle-button"
          onClick={() => open('move')}
          disabled={disabled || choices.length === 0}
          title={choices.length === 0 ? 'Create another semester under Academic Management first.' : undefined}
        >
          <ArrowRightCircle aria-hidden="true" /> Move to next semester
        </button>
      </div>

      {dialog === 'status' ? (
        <Modal onClose={pending ? () => undefined : () => setDialog(null)} showClose={!pending}>
          <div className="eyebrow orange-text">Enrollment status</div>
          <h2>Change enrollment status</h2>
          <div className="student-enrollment-choices" role="radiogroup" aria-label="Enrollment status">
            {STATUS_CHOICES.map(([value, hint]) => (
              <label key={value} className={status === value ? 'is-selected' : undefined}>
                <input
                  type="radio"
                  name="enrollmentStatus"
                  value={value}
                  checked={status === value}
                  onChange={() => setStatus(value)}
                  disabled={pending}
                />
                <span>
                  <strong>{value}</strong>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </div>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button className="outline-button" type="button" onClick={() => setDialog(null)} disabled={pending}>
              Cancel
            </button>
            <button
              className="button"
              type="button"
              disabled={pending || status === DB_TO_CHOICE[current.status]}
              onClick={() => run(() => changeStudentEnrollmentStatus(current.id, status))}
            >
              {pending ? 'Saving…' : 'Save status'}
            </button>
          </div>
        </Modal>
      ) : null}

      {dialog === 'move' ? (
        <Modal onClose={pending ? () => undefined : () => setDialog(null)} showClose={!pending}>
          <div className="eyebrow orange-text">Semester progression</div>
          <h2>Move to next semester</h2>
          <p className="modal-muted">
            Creates an Active enrollment in the chosen semester and enrolls the student in its course offerings. The
            current enrollment is marked Completed and stays in the history.
          </p>
          <label className="student-enrollment-select">
            Semester
            <select value={semesterId} onChange={(e) => setSemesterId(e.target.value)} disabled={pending}>
              <option value="">Select semester</option>
              {choices.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                  {option.id === suggestedNextSemesterId ? ' (next)' : ''}
                </option>
              ))}
            </select>
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button className="outline-button" type="button" onClick={() => setDialog(null)} disabled={pending}>
              Cancel
            </button>
            <button
              className="button"
              type="button"
              disabled={pending || !semesterId}
              onClick={() => run(() => moveStudentToSemester(current.id, semesterId))}
            >
              {pending ? 'Moving…' : 'Move student'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

/** Enroll a student (with no current enrollment) in a programme + semester. */
function EnrollStudent({
  studentUserId,
  hasPast,
  semesterOptions,
  programOptions,
  suggestedProgramId,
  suggestedSemesterId,
  disabled,
}: {
  studentUserId: string
  hasPast: boolean
  semesterOptions: Array<{ id: string; label: string }>
  programOptions: Array<{ id: string; label: string }>
  suggestedProgramId: string | null
  suggestedSemesterId: string | null
  disabled?: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [programId, setProgramId] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, startTransition] = useTransition()

  function start() {
    setError('')
    setNotice('')
    setProgramId(
      suggestedProgramId && programOptions.some((p) => p.id === suggestedProgramId) ? suggestedProgramId : '',
    )
    setSemesterId(suggestedSemesterId ?? '')
    setOpen(true)
  }

  function submit() {
    setError('')
    startTransition(async () => {
      const result = await enrollStudentInProgram(studentUserId, programId, semesterId)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setOpen(false)
      setNotice(result.message)
      router.refresh()
    })
  }

  const blocked = programOptions.length === 0 || semesterOptions.length === 0

  return (
    <div className="student-enrollment-actions">
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      <p className="student-profile-note">
        {hasPast ? 'No current enrollment. The last one is finished.' : 'No program enrollment yet.'}
      </p>
      <div className="student-enrollment-buttons">
        <button
          type="button"
          className="button lifecycle-button"
          onClick={start}
          disabled={disabled || blocked}
          title={
            programOptions.length === 0
              ? 'Create an active program first.'
              : semesterOptions.length === 0
                ? 'Create a semester under Academic Management first.'
                : undefined
          }
        >
          <GraduationCap aria-hidden="true" /> Enroll student
        </button>
      </div>

      {open ? (
        <Modal onClose={pending ? () => undefined : () => setOpen(false)} showClose={!pending}>
          <div className="eyebrow orange-text">Enrollment</div>
          <h2>Enroll student</h2>
          <p className="modal-muted">
            Creates an Active enrollment in the chosen program and semester. The courses of that semester in the
            program&apos;s curriculum open automatically and the student is enrolled in them.
          </p>
          <label className="student-enrollment-select">
            Program
            <select value={programId} onChange={(e) => setProgramId(e.target.value)} disabled={pending}>
              <option value="">Select program</option>
              {programOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="student-enrollment-select">
            Semester
            <select value={semesterId} onChange={(e) => setSemesterId(e.target.value)} disabled={pending}>
              <option value="">Select semester</option>
              {semesterOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button className="outline-button" type="button" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </button>
            <button
              className="button"
              type="button"
              disabled={pending || !programId || !semesterId}
              onClick={submit}
            >
              {pending ? 'Enrolling…' : 'Enroll student'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
