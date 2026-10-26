'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { updateInstructorIdentity } from '@/lib/admin/identity-actions'
import type { IdentityUpdateResult } from '@/lib/admin/identity-update'
import type { ProvisionActionResult } from '@/lib/provisioning/action-result'
import { createInstructorAccount } from '@/lib/provisioning/actions'
import type { Instructor } from '@/types'

export type InstructorFormSaveResult =
  | { kind: 'updated'; result: Extract<IdentityUpdateResult, { ok: true }> }
  | { kind: 'provisioned'; result: Extract<ProvisionActionResult, { ok: true }> }

export function InstructorFormModal({
  instructor,
  onClose,
  onSaved,
}: {
  instructor?: Instructor
  onClose: () => void
  onSaved: (result: InstructorFormSaveResult) => void
}) {
  const isEdit = Boolean(instructor)
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)

    startTransition(async () => {
      if (isEdit) {
        const result = await updateInstructorIdentity(formData)
        if (!result.ok) {
          setError(result.message)
          return
        }
        router.refresh()
        onSaved({ kind: 'updated', result })
        return
      }

      const result = await createInstructorAccount(formData)
      if (!result.ok) {
        setError(result.message)
        return
      }
      router.refresh()
      onSaved({ kind: 'provisioned', result })
    })
  }

  return (
    <Modal className="admin-instructor-form" onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">{isEdit ? 'Instructor management' : 'New instructor'}</div>
      <h2>{isEdit ? 'Edit Instructor' : 'Add Instructor'}</h2>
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
            <input name="firstName" required disabled={pending} defaultValue={instructor?.name.split(' ')[0]} />
          </label>
          <label>
            Last Name
            <input
              name="lastName"
              required
              disabled={pending}
              defaultValue={instructor?.name.split(' ').slice(1).join(' ')}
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
              defaultValue={instructor?.email}
            />
          </label>
          <label>
            Phone
            <input name="phone" disabled={pending} defaultValue={instructor?.phone} />
          </label>
          <label>
            Date of Birth
            <input
              name="dateOfBirth"
              type="date"
              disabled={pending}
              defaultValue={isEdit ? instructor?.dateOfBirth || '' : undefined}
            />
          </label>
          <label>
            City / Country
            <input
              name="cityCountry"
              disabled={pending}
              defaultValue={isEdit ? instructor?.city || '' : ''}
              placeholder="City, Country"
            />
          </label>
        </div>
        <div className="form-section-label">Professional Information</div>
        <div className="course-form-grid">
          {isEdit ? (
            <label>
              Instructor ID
              <input
                name="instructorNumber"
                readOnly
                disabled={pending}
                defaultValue={instructor?.id || ''}
              />
            </label>
          ) : (
            <label>
              Instructor ID
              <input
                readOnly
                disabled
                placeholder="Assigned automatically on save (INS-YYYY-nnn)"
                aria-describedby="instructor-id-auto-hint"
              />
              <span id="instructor-id-auto-hint" className="provision-password-hint">
                Official Instructor ID is generated on the server when the account is created.
              </span>
            </label>
          )}
          {!isEdit ? (
            <>
              <label>
                Professional Title
                <input name="titleDisplay" disabled={pending} defaultValue="Instructor" />
              </label>
              <label>
                Department
                <select name="departmentDisplay" disabled={pending} defaultValue="Computer Science">
                  <option>Computer Science</option>
                  <option>Business</option>
                  <option>Accounting</option>
                  <option>Languages</option>
                </select>
              </label>
              <label>
                Years of Experience
                <input name="experienceDisplay" type="number" disabled={pending} defaultValue={5} min={0} />
              </label>
            </>
          ) : null}
          <label>
            Specialization
            <input name="specialization" disabled={pending} defaultValue={instructor?.specialization} />
          </label>
          <label className="full-field">
            Bio
            <textarea name="bio" disabled={pending} defaultValue={isEdit ? instructor?.bio || '' : ''} />
          </label>
        </div>
        <div className="form-section-label">Account</div>
        <div className="course-form-grid">
          <label>
            Account Status
            <select name="accountStatus" disabled={pending} defaultValue={instructor?.status || 'Active'}>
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
            Email and instructor ID cannot be changed here. Title, department, and experience remain display-only until a
            later phase.
          </p>
        ) : (
          <p className="provision-password-hint">
            Share the temporary password with the instructor securely. PPC does not email credentials from this form.
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending} aria-busy={pending}>
            {pending ? (isEdit ? 'Saving…' : 'Creating account…') : isEdit ? 'Save Changes' : 'Add Instructor'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
