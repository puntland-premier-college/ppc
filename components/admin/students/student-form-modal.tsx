'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { programs } from '@/data/programs'
import { resolveProgramName } from '@/data/resolve'
import { STUDENT_GENDER_OPTIONS } from '@/lib/admin/student-gender'
import { updateStudentIdentity } from '@/lib/admin/identity-actions'
import type { IdentityUpdateResult } from '@/lib/admin/identity-update'
import type { ProvisionActionResult } from '@/lib/provisioning/action-result'
import { createStudentAccount } from '@/lib/provisioning/actions'
import type { Student } from '@/types'

export type StudentFormSaveResult =
  | { kind: 'updated'; result: Extract<IdentityUpdateResult, { ok: true }> }
  | { kind: 'provisioned'; result: Extract<ProvisionActionResult, { ok: true }> }

export function StudentFormModal({
  student,
  onClose,
  onSaved,
}: {
  student?: Student
  onClose: () => void
  onSaved: (result: StudentFormSaveResult) => void
}) {
  const isEdit = Boolean(student)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)

    startTransition(async () => {
      if (isEdit) {
        const result = await updateStudentIdentity(formData)
        if (!result.ok) {
          setError(result.message)
          return
        }
        router.refresh()
        onSaved({ kind: 'updated', result })
        return
      }

      const result = await createStudentAccount(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved({ kind: 'provisioned', result })
    })
  }

  return (
    <Modal className="admin-student-form" onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">{isEdit ? 'Student management' : 'New student'}</div>
      <h2>{isEdit ? 'Edit Student' : 'Add Student'}</h2>
      {error ? (
        <Notice tone="error" className="provision-form-notice">
          {error}
        </Notice>
      ) : null}
      <form onSubmit={handleSubmit}>
        <div className="form-section-label">Personal Information</div>
        <div className="course-form-grid">
          <label>
            First Name
            <input name="firstName" required disabled={pending} defaultValue={student?.name.split(' ')[0]} />
          </label>
          <label>
            Last Name
            <input
              name="lastName"
              required
              disabled={pending}
              defaultValue={student?.name.split(' ').slice(1).join(' ')}
            />
          </label>
          <label>
            Email
            <input
              name="email"
              type="email"
              required={!isEdit}
              readOnly={isEdit}
              disabled={pending || isEdit}
              defaultValue={student?.email}
            />
          </label>
          <label>
            Phone
            <input name="phone" disabled={pending} defaultValue={student?.phone} />
          </label>
          <label>
            Date of Birth
            <input
              name="dateOfBirth"
              type="date"
              disabled={pending}
              defaultValue={isEdit ? student?.dateOfBirth || '' : undefined}
            />
          </label>
          {!isEdit ? (
            <label>
              Gender
              <select name="gender" disabled={pending} defaultValue="Female">
                {STUDENT_GENDER_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            City / Country
            <input
              name="cityCountry"
              disabled={pending}
              defaultValue={isEdit ? student?.location || '' : ''}
              placeholder="City, Country"
            />
          </label>
        </div>
        <div className="form-section-label">Academic Information</div>
        <div className="course-form-grid">
          {isEdit ? (
            <label>
              Student ID
              <input name="studentNumber" readOnly disabled={pending} defaultValue={student?.id || ''} />
            </label>
          ) : (
            <label>
              Student ID
              <input
                readOnly
                disabled
                placeholder="Assigned automatically on save (PPC-YYYY-nnn)"
                aria-describedby="student-id-auto-hint"
              />
              <span id="student-id-auto-hint" className="provision-password-hint">
                Official Student ID is generated on the server when the account is created.
              </span>
            </label>
          )}
          {!isEdit ? (
            <>
              <label>
                Program
                <select name="programDisplay" disabled={pending} defaultValue={programs[0].name}>
                  {programs.map((item) => (
                    <option key={item.name}>{item.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Academic Year
                <select name="academicYearDisplay" disabled={pending} defaultValue="2026">
                  <option>2026</option>
                  <option>2027</option>
                </select>
              </label>
              <label>
                Enrollment Status
                <select name="enrollmentDisplay" disabled={pending} defaultValue="Not Enrolled">
                  <option>Enrolled</option>
                  <option>Not Enrolled</option>
                </select>
              </label>
              <label>
                Admission Date
                <input name="admissionDate" type="date" disabled={pending} />
              </label>
            </>
          ) : (
            <label>
              Program
              <input
                disabled
                readOnly
                defaultValue={student?.programId ? resolveProgramName(student.programId) : '—'}
              />
            </label>
          )}
        </div>
        <div className="form-section-label">Account</div>
        <div className="course-form-grid">
          <label>
            Account Status
            <select name="accountStatus" disabled={pending} defaultValue={student?.status || 'Active'}>
              <option>Active</option>
              <option>Pending</option>
              <option>Suspended</option>
            </select>
          </label>
          {!isEdit ? (
            <label>
              Temporary Password
              <input
                name="temporaryPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                disabled={pending}
                placeholder="Min. 8 characters"
              />
            </label>
          ) : null}
        </div>
        {isEdit ? (
          <p className="provision-password-hint">
            Email and student ID cannot be changed here. Program and enrollment remain mock-only until a later phase.
          </p>
        ) : (
          <p className="provision-password-hint">
            Share the temporary password with the student securely. PPC does not email credentials from this form.
            Gender is collected for the form only and is not stored until a schema field exists.
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending} aria-busy={pending}>
            {pending ? (isEdit ? 'Saving…' : 'Creating account…') : isEdit ? 'Save Changes' : 'Add Student'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
