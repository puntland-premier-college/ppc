'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { promoteStudentsToSemester } from '@/lib/admin/student-enrollment-actions'
import type { SemesterProgramGroup } from '@/lib/admin/semester-overview'

type Outcome = { enrollmentId: string; ok: boolean; message: string }

/** Moves selected students of one programme from this semester to another, in one go. */
export function PromoteStudentsModal({
  group,
  fromSemesterId,
  fromLabel,
  semesterOptions,
  suggestedNextSemesterId,
  onClose,
}: {
  group: SemesterProgramGroup
  fromSemesterId: string
  fromLabel: string
  semesterOptions: Array<{ id: string; label: string }>
  suggestedNextSemesterId: string | null
  onClose: () => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [toSemesterId, setToSemesterId] = useState(suggestedNextSemesterId ?? '')
  const [selected, setSelected] = useState<string[]>(() => group.studentList.map((s) => s.enrollmentId))
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ message: string; outcomes: Outcome[] } | null>(null)

  const targets = useMemo(
    () => semesterOptions.filter((option) => option.id !== fromSemesterId),
    [semesterOptions, fromSemesterId],
  )
  const allSelected = selected.length === group.studentList.length
  const nameOf = (enrollmentId: string) =>
    group.studentList.find((s) => s.enrollmentId === enrollmentId)?.name ?? 'Student'

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))
  }

  function submit() {
    setError('')
    startTransition(async () => {
      const response = await promoteStudentsToSemester({
        programId: group.programId,
        fromSemesterId,
        toSemesterId,
        enrollmentIds: selected,
      })
      if (!response.ok) {
        setError(response.message)
        return
      }
      setResult({ message: response.message, outcomes: response.outcomes })
      router.refresh()
    })
  }

  const target = targets.find((t) => t.id === toSemesterId)

  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending} labelledBy="promote-title">
      <div className="eyebrow orange-text">Semester progression</div>
      <h2 id="promote-title">Promote students</h2>

      {result ? (
        <>
          <Notice tone={result.outcomes.every((o) => o.ok) ? 'success' : 'error'}>{result.message}</Notice>
          <ul className="promote-outcomes">
            {result.outcomes.map((o) => (
              <li key={o.enrollmentId} className={o.ok ? 'is-ok' : 'is-failed'}>
                <strong>{nameOf(o.enrollmentId)}</strong>
                <span>{o.ok ? `Moved to ${target?.label ?? 'the new semester'}` : o.message}</span>
              </li>
            ))}
          </ul>
          <div className="modal-actions">
            <button className="button" type="button" onClick={onClose}>
              Done
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="modal-muted">
            Moves the selected <strong>{group.programName}</strong> students from <strong>{fromLabel}</strong> to the
            semester you choose. Each student gets an Active enrollment there and is enrolled in that semester&apos;s
            curriculum courses; their current enrollment is marked Completed and stays in their history. Untick
            students who are not moving on.
          </p>

          <label className="student-enrollment-select">
            Move to
            <select value={toSemesterId} onChange={(e) => setToSemesterId(e.target.value)} disabled={pending}>
              <option value="">Select semester</option>
              {targets.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                  {option.id === suggestedNextSemesterId ? ' (next)' : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="promote-list-head">
            <label className="curriculum-check">
              <input
                type="checkbox"
                checked={allSelected}
                disabled={pending}
                onChange={() => setSelected(allSelected ? [] : group.studentList.map((s) => s.enrollmentId))}
              />
              <span>
                {selected.length} of {group.studentList.length} selected
              </span>
            </label>
          </div>
          <ul className="promote-students">
            {group.studentList.map((student) => (
              <li key={student.enrollmentId}>
                <label className="curriculum-check">
                  <input
                    type="checkbox"
                    checked={selected.includes(student.enrollmentId)}
                    disabled={pending}
                    onChange={() => toggle(student.enrollmentId)}
                  />
                  <span>
                    <strong>{student.name}</strong>
                    {student.studentNumber ? <small>{student.studentNumber}</small> : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>

          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button className="outline-button" type="button" disabled={pending} onClick={onClose}>
              Cancel
            </button>
            <button
              className="button"
              type="button"
              disabled={pending || !toSemesterId || selected.length === 0}
              onClick={submit}
            >
              {pending
                ? 'Moving…'
                : `Move ${selected.length} student${selected.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
