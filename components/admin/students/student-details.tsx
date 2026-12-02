'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { AccountLifecycleActions } from '@/components/admin/account-lifecycle-actions'
import { StudentFinancePanel } from '@/components/admin/students/student-finance-panel'
import { StudentFormModal } from '@/components/admin/students/student-form-modal'
import { StudentProfileBody } from '@/components/admin/students/student-profile-body'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatusBadge } from '@/components/shared/status-badge'
import { updateStudentIdentity } from '@/lib/admin/identity-actions'
import { buildStudentIdentityFormData } from '@/lib/admin/identity-form'
import type { PaymentFormOptions } from '@/lib/admin/payment-shared'
import type { StudentFullProfile } from '@/lib/admin/student-profile'
import type { StudentStatement } from '@/lib/finance/statement'
import { getInitials } from '@/lib/format'
import type { Student } from '@/types'

export function AdminStudentDetails({
  student,
  profile,
  profileError,
  finance,
  financeError,
}: {
  student: Student
  profile: StudentFullProfile | null
  profileError?: string | null
  finance?: { userId: string; statement: StudentStatement; paymentOptions: PaymentFormOptions } | null
  financeError?: string | null
}) {
  const router = useRouter()
  const archived = student.status === 'Archived'
  const [edit, setEdit] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [statusValue, setStatusValue] = useState(student.status)
  const [statusError, setStatusError] = useState('')
  const [notice, setNotice] = useState('')
  const [statusPending, startStatusTransition] = useTransition()

  function confirmStatusChange() {
    setStatusError('')
    startStatusTransition(async () => {
      const result = await updateStudentIdentity(
        buildStudentIdentityFormData({
          studentNumber: student.id,
          fullName: student.name,
          phone: student.phone,
          location: student.location,
          dateOfBirth: student.dateOfBirth,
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
      <section className="dashboard-content admin-student-details">
        <Link className="back-course-link" href="/admin/students">
          ← Back to Students
        </Link>
        <header className="admin-student-detail-header">
          <div className="admin-student-identity">
            {profile?.photoUrl ? (
              // Signed, short-lived URL from a private bucket; next/image would cache it.
              // eslint-disable-next-line @next/next/no-img-element
              <img className="student-photo" src={profile.photoUrl} alt={`Photo of ${student.name}`} />
            ) : (
              <span className="student-avatar large">{getInitials(student.name)}</span>
            )}
            <div>
              <div className="eyebrow orange-text">Student profile</div>
              <h1>{student.name}</h1>
              <p>
                {student.id} · {student.email}
              </p>
              <div className="student-profile-tags">
                <StatusBadge status={student.status} />
                {profile?.program ? (
                  <span className="student-profile-tag">{profile.program.code}</span>
                ) : null}
                {profile?.admission?.studyLevel ? (
                  <span className="student-profile-tag">
                    {profile.admission.studyLevel === 'bachelor' ? 'Bachelor' : 'Diploma'}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <div className="lifecycle-header-actions">
            {/* Archived accounts can only be restored; editing status here would un-archive them. */}
            <button className="outline-button" onClick={() => setEdit(true)} disabled={archived}>
              Edit Student
            </button>
            <button
              className="button"
              disabled={archived}
              onClick={() => {
                setStatusValue(student.status)
                setStatusError('')
                setStatusOpen(true)
              }}
            >
              Change Status
            </button>
            <AccountLifecycleActions
              kind="student"
              number={student.id}
              name={student.name}
              archived={archived}
              onNotice={setNotice}
            />
          </div>
        </header>
        {archived ? (
          <p className="lifecycle-archived-banner">
            This student is archived: they cannot sign in and are hidden from the default student list. Use Restore
            to reactivate the account.
          </p>
        ) : null}
        {notice ? <Notice tone="success">{notice}</Notice> : null}
        {profile ? (
          <StudentProfileBody student={student} profile={profile} />
        ) : (
          <Notice tone="error">
            {profileError ?? 'Admission details could not be loaded for this student.'}
          </Notice>
        )}
        {finance ? (
          <StudentFinancePanel
            studentUserId={finance.userId}
            statement={finance.statement}
            paymentOptions={finance.paymentOptions}
            disabled={archived}
          />
        ) : financeError ? (
          <Notice tone="error">{financeError}</Notice>
        ) : null}
        {edit && (
          <StudentFormModal
            student={student}
            onClose={() => setEdit(false)}
            onSaved={(save) => {
              setEdit(false)
              if (save.kind === 'updated') setNotice(save.result.message)
            }}
          />
        )}
        {statusOpen && (
          <Modal onClose={statusPending ? () => undefined : () => setStatusOpen(false)} showClose={!statusPending}>
            <div className="eyebrow orange-text">Student status</div>
            <h2>Change student status?</h2>
            <p className="modal-muted">
              Updates account status for {student.name} through the same persisted identity update path as Edit Student.
            </p>
            {statusError ? (
              <Notice tone="error" className="provision-form-notice">
                {statusError}
              </Notice>
            ) : null}
            <select
              value={statusValue}
              onChange={(event) => setStatusValue(event.target.value as Student['status'])}
              aria-label="Student status"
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
