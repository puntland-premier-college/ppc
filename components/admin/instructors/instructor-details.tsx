'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { AccountLifecycleActions } from '@/components/admin/account-lifecycle-actions'
import { InstructorFormModal } from '@/components/admin/instructors/instructor-form-modal'
import { InstructorProfileBody } from '@/components/admin/instructors/instructor-profile-body'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatusBadge } from '@/components/shared/status-badge'
import { updateInstructorIdentity } from '@/lib/admin/identity-actions'
import { buildInstructorIdentityFormData } from '@/lib/admin/identity-form'
import type { InstructorFullProfile } from '@/lib/admin/instructor-profile'
import { ACADEMIC_TITLE_LABELS } from '@/lib/admin/instructor-registration/types'
import { getInitials } from '@/lib/format'
import type { Instructor } from '@/types'

export function AdminInstructorDetails({
  instructor,
  profile,
  profileError,
}: {
  instructor: Instructor
  profile: InstructorFullProfile | null
  profileError?: string | null
}) {
  const router = useRouter()
  const [edit, setEdit] = useState(false)
  const archived = instructor.status === 'Archived'
  const title = profile?.employment.academicTitle
    ? ACADEMIC_TITLE_LABELS[profile.employment.academicTitle as keyof typeof ACADEMIC_TITLE_LABELS]
    : instructor.title
  const department = profile?.employment.department || instructor.department
  const [statusOpen, setStatusOpen] = useState(false)
  const [statusValue, setStatusValue] = useState(instructor.status)
  const [statusError, setStatusError] = useState('')
  const [notice, setNotice] = useState('')
  const [statusPending, startStatusTransition] = useTransition()

  function confirmStatusChange() {
    setStatusError('')
    startStatusTransition(async () => {
      const result = await updateInstructorIdentity(
        buildInstructorIdentityFormData({
          instructorNumber: instructor.id,
          fullName: instructor.name,
          phone: instructor.phone,
          city: instructor.city,
          dateOfBirth: instructor.dateOfBirth,
          specialization: instructor.specialization,
          bio: instructor.bio,
          accountStatus: statusValue,
        }),
      )
      if (!result.ok) {
        setStatusError(result.message)
        return
      }
      setStatusOpen(false)
      setNotice(result.message)
      router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content admin-instructor-details">
        <Link className="back-course-link" href="/admin/instructors">
          ← Back to Instructors
        </Link>
        <header className="admin-student-detail-header">
          <div className="admin-student-identity">
            {profile?.photoUrl ? (
              // Signed, short-lived URL from a private bucket; next/image would cache it.
              // eslint-disable-next-line @next/next/no-img-element
              <img className="student-photo" src={profile.photoUrl} alt={`Photo of ${instructor.name}`} />
            ) : (
              <span className="student-avatar large">{getInitials(instructor.name)}</span>
            )}
            <div>
              <div className="eyebrow orange-text">Instructor profile</div>
              <h1>{instructor.name}</h1>
              <p>{[instructor.id, title, department].filter(Boolean).join(' · ')}</p>
              <div className="student-profile-tags">
                <StatusBadge status={instructor.status} />
              </div>
            </div>
          </div>
          <div className="lifecycle-header-actions">
            {/* Archived accounts can only be restored; editing status here would un-archive them. */}
            <button className="outline-button" onClick={() => setEdit(true)} disabled={archived}>
              Edit Instructor
            </button>
            <button
              className="outline-button"
              disabled={archived}
              onClick={() => {
                setStatusValue(instructor.status)
                setStatusError('')
                setStatusOpen(true)
              }}
            >
              Change Status
            </button>
            {/* Course assignment lives on each course (Admin → Courses → Assign Instructor). */}
            {archived ? null : (
              <Link className="button" href="/admin/courses">
                Assign Course
              </Link>
            )}
            <AccountLifecycleActions
              kind="instructor"
              number={instructor.id}
              name={instructor.name}
              archived={archived}
              onNotice={setNotice}
            />
          </div>
        </header>
        {archived ? (
          <p className="lifecycle-archived-banner">
            This instructor is archived: they cannot sign in and are hidden from the default instructor list. Use
            Restore to reactivate the account.
          </p>
        ) : null}
        {notice && <Notice>{notice}</Notice>}
        {profile ? (
          <InstructorProfileBody instructor={instructor} profile={profile} />
        ) : (
          <Notice tone="error">{profileError ?? 'Instructor details could not be loaded.'}</Notice>
        )}
        {edit && (
          <InstructorFormModal
            instructor={instructor}
            onClose={() => setEdit(false)}
            onSaved={(save) => {
              setEdit(false)
              if (save.kind === 'updated') setNotice(save.result.message)
            }}
          />
        )}
        {statusOpen && (
          <Modal onClose={statusPending ? () => undefined : () => setStatusOpen(false)} showClose={!statusPending}>
            <div className="eyebrow orange-text">Instructor status</div>
            <h2>Change instructor status?</h2>
            <p className="modal-muted">
              Updates account status for {instructor.name} through the same persisted identity update path as Edit
              Instructor.
            </p>
            {statusError ? (
              <Notice tone="error" className="provision-form-notice">
                {statusError}
              </Notice>
            ) : null}
            <select
              value={statusValue}
              onChange={(event) => setStatusValue(event.target.value as Instructor['status'])}
              aria-label="Instructor status"
              disabled={statusPending}
            >
              <option>Active</option>
              <option>Pending</option>
              <option>Suspended</option>
            </select>
            <div className="modal-actions">
              <button
                className="outline-button"
                onClick={() => setStatusOpen(false)}
                disabled={statusPending}
              >
                Cancel
              </button>
              <button
                className="button"
                onClick={confirmStatusChange}
                disabled={statusPending}
                aria-busy={statusPending}
              >
                {statusPending ? 'Saving…' : 'Confirm Status'}
              </button>
            </div>
          </Modal>
        )}
      </section>
    </>
  )
}
