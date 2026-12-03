'use client'

import { KeyRound, Plus, ShieldCheck, UserMinus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { createStaff, removeStaff, setStaffRole } from '@/lib/admin/staff-actions'
import type { StaffMember, StaffRole } from '@/lib/admin/staff'

type Result = { ok: boolean; message: string }

export function StaffManager({
  staff,
  roles,
  currentUserId,
  canManage,
}: {
  staff: StaffMember[]
  roles: StaffRole[]
  currentUserId: string
  canManage: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [notice, setNotice] = useState<Result | null>(null)
  const [adding, setAdding] = useState(false)
  const [changing, setChanging] = useState<StaffMember | null>(null)
  const [removing, setRemoving] = useState<StaffMember | null>(null)
  const [formError, setFormError] = useState('')

  function run(action: (fd: FormData) => Promise<Result>, fd: FormData, close: () => void) {
    setFormError('')
    start(async () => {
      const r = await action(fd)
      if (!r.ok) {
        setFormError(r.message)
        return
      }
      close()
      setNotice(r)
      router.refresh()
    })
  }

  return (
    <>
      <div className="staff-toolbar">
        <p className="settings-hint">
          {staff.length} admin user{staff.length === 1 ? '' : 's'}. Everyone here can sign in to the admin portal; their
          role decides which sections they see and change.
        </p>
        {canManage ? (
          <button type="button" className="button cce-icon-button" onClick={() => { setFormError(''); setAdding(true) }}>
            <Plus aria-hidden /> Add staff
          </button>
        ) : null}
      </div>
      {notice ? <Notice tone={notice.ok ? 'success' : 'error'}>{notice.message}</Notice> : null}

      <div className="managed-student-table-wrap">
        <table className="managed-student-table staff-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Status</th>
              {canManage ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {staff.map((m) => {
              const isMe = m.userId === currentUserId
              return (
                <tr key={m.userId}>
                  <td>
                    <strong>{m.fullName}</strong>
                    {isMe ? <span className="staff-me">You</span> : null}
                    <small className="finance-sub">{m.email}</small>
                  </td>
                  <td>
                    <span className={`staff-role ${m.roleKey === 'super_admin' ? 'is-super' : ''} ${m.roleId ? '' : 'is-missing'}`}>
                      {m.roleKey === 'super_admin' ? <ShieldCheck aria-hidden /> : null}
                      {m.roleName}
                    </span>
                  </td>
                  <td>
                    {m.mustChangePassword ? (
                      <span className="staff-status is-pending">
                        <KeyRound aria-hidden /> Must set password
                      </span>
                    ) : (
                      <span className={`staff-status ${m.status === 'active' ? 'is-active' : ''}`}>
                        {m.status === 'active' ? 'Active' : m.status}
                      </span>
                    )}
                  </td>
                  {canManage ? (
                    <td className="staff-actions">
                      {isMe ? (
                        <small className="finance-sub">Another Super Admin can change your role.</small>
                      ) : (
                        <>
                          <button type="button" className="outline-button" disabled={pending} onClick={() => { setFormError(''); setChanging(m) }}>
                            Change role
                          </button>
                          <button
                            type="button"
                            className="outline-button lifecycle-button danger-outline"
                            disabled={pending}
                            onClick={() => { setFormError(''); setRemoving(m) }}
                          >
                            <UserMinus aria-hidden /> Remove
                          </button>
                        </>
                      )}
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {adding ? (
        <AddStaffModal
          roles={roles}
          pending={pending}
          error={formError}
          onClose={() => setAdding(false)}
          onSubmit={(fd) => run(createStaff, fd, () => setAdding(false))}
        />
      ) : null}

      {changing ? (
        <Modal onClose={pending ? () => undefined : () => setChanging(null)} showClose={!pending}>
          <div className="eyebrow orange-text">Change role</div>
          <h2>{changing.fullName}</h2>
          <p className="modal-muted">The new role applies the next time they open a page.</p>
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <form
            className="settings-form"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault()
              const fd = new FormData(e.currentTarget)
              fd.set('userId', changing.userId)
              run(setStaffRole, fd, () => setChanging(null))
            }}
          >
            <RolePicker roles={roles} defaultValue={changing.roleId ?? ''} />
            <div className="modal-actions">
              <button type="button" className="outline-button" onClick={() => setChanging(null)} disabled={pending}>
                Cancel
              </button>
              <button type="submit" className="button" disabled={pending}>
                {pending ? 'Saving…' : 'Save role'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {removing ? (
        <Modal onClose={pending ? () => undefined : () => setRemoving(null)} showClose={!pending}>
          <div className="eyebrow lifecycle-danger-text">Remove admin access</div>
          <h2>Remove {removing.fullName}?</h2>
          <p className="modal-muted">
            They will no longer be able to open the admin portal. Their account and the history of what they did stay on
            record. You can add them again later.
          </p>
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={() => setRemoving(null)} disabled={pending}>
              Cancel
            </button>
            <button
              type="button"
              className="button lifecycle-danger"
              disabled={pending}
              onClick={() => {
                const fd = new FormData()
                fd.set('userId', removing.userId)
                run(removeStaff, fd, () => setRemoving(null))
              }}
            >
              {pending ? 'Removing…' : 'Remove access'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}

function RolePicker({ roles, defaultValue }: { roles: StaffRole[]; defaultValue: string }) {
  const [value, setValue] = useState(defaultValue)
  const chosen = roles.find((r) => r.id === value)
  return (
    <div className="settings-field">
      <label className="settings-label" htmlFor="staff-role">
        Role
      </label>
      <select id="staff-role" name="roleId" required value={value} onChange={(e) => setValue(e.target.value)}>
        <option value="" disabled>
          Choose a role
        </option>
        {roles.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      {chosen?.description ? <span className="settings-hint">{chosen.description}</span> : null}
    </div>
  )
}

function AddStaffModal({
  roles,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  roles: StaffRole[]
  pending: boolean
  error: string
  onClose: () => void
  onSubmit: (fd: FormData) => void
}) {
  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">Add staff</div>
      <h2>New admin user</h2>
      <p className="modal-muted">
        Creates a sign-in account for the admin portal. Give the person the temporary password; they must choose their
        own password the first time they sign in.
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form
        className="settings-form"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault()
          onSubmit(new FormData(e.currentTarget))
        }}
      >
        <div className="settings-grid">
          <div className="settings-field is-wide">
            <label className="settings-label" htmlFor="staff-name">Full name</label>
            <input id="staff-name" name="fullName" required minLength={3} maxLength={120} disabled={pending} autoFocus />
          </div>
          <div className="settings-field">
            <label className="settings-label" htmlFor="staff-email">Email</label>
            <input id="staff-email" name="email" type="email" required maxLength={120} disabled={pending} autoComplete="off" />
          </div>
          <div className="settings-field">
            <label className="settings-label" htmlFor="staff-phone">
              Phone <span className="settings-optional">optional</span>
            </label>
            <input id="staff-phone" name="phone" inputMode="tel" maxLength={20} disabled={pending} placeholder="+252 90 7000000" />
          </div>
          <div className="is-wide">
            <RolePicker roles={roles} defaultValue="" />
          </div>
          <div className="settings-field is-wide">
            <label className="settings-label" htmlFor="staff-temp">Temporary password</label>
            <input id="staff-temp" name="temporaryPassword" required minLength={8} disabled={pending} autoComplete="new-password" />
            <span className="settings-hint">At least 8 characters with letters and numbers. Share it privately.</span>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Creating…' : 'Create account'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
