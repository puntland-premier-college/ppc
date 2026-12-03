'use client'

import { Lock, Plus, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  ADMIN_SECTIONS,
  LEVEL_LABEL,
  NO_PERMISSIONS,
  type AdminPermissions,
  type PermissionLevel,
} from '@/lib/admin/permissions'
import { deleteRole, saveRole } from '@/lib/admin/staff-actions'
import type { StaffRole } from '@/lib/admin/staff'

type Result = { ok: boolean; message: string }
const LEVELS: PermissionLevel[] = ['none', 'view', 'manage']
const SUPER_ADMIN_ONLY: string[] = ['users', 'settings']

export function RolesManager({ roles, canManage }: { roles: StaffRole[]; canManage: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [notice, setNotice] = useState<Result | null>(null)
  const [editing, setEditing] = useState<StaffRole | 'new' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<StaffRole | null>(null)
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
          A role decides what a staff member can see and change. Ready-made roles can be adjusted; Super Admin always
          has full access.
        </p>
        {canManage ? (
          <button type="button" className="button cce-icon-button" onClick={() => { setFormError(''); setEditing('new') }}>
            <Plus aria-hidden /> New role
          </button>
        ) : null}
      </div>
      {notice ? <Notice tone={notice.ok ? 'success' : 'error'}>{notice.message}</Notice> : null}

      <div className="roles-grid">
        {roles.map((role) => {
          const locked = role.key === 'super_admin'
          return (
            <article key={role.id} className={`role-card${locked ? ' is-super' : ''}`}>
              <header>
                <div>
                  <h3>
                    {role.name} {locked ? <Lock aria-label="Cannot be changed" /> : null}
                  </h3>
                  <p>{role.description || 'No description.'}</p>
                </div>
                <span className="role-count">
                  {role.staffCount} staff
                </span>
              </header>
              <ul className="role-perms">
                {ADMIN_SECTIONS.map((s) => {
                  const level = locked ? 'manage' : role.permissions[s.key]
                  return (
                    <li key={s.key} className={`is-${level}`}>
                      <span>{s.label}</span>
                      <strong>{LEVEL_LABEL[level]}</strong>
                    </li>
                  )
                })}
              </ul>
              {canManage && !locked ? (
                <footer>
                  <button type="button" className="outline-button" disabled={pending} onClick={() => { setFormError(''); setEditing(role) }}>
                    Edit permissions
                  </button>
                  {!role.isSystem ? (
                    <button
                      type="button"
                      className="outline-button lifecycle-button danger-outline cce-icon-button"
                      disabled={pending}
                      onClick={() => { setFormError(''); setConfirmDelete(role) }}
                    >
                      <Trash2 aria-hidden /> Delete
                    </button>
                  ) : (
                    <small className="finance-sub">Ready-made role</small>
                  )}
                </footer>
              ) : null}
            </article>
          )
        })}
      </div>

      {editing ? (
        <RoleEditor
          role={editing === 'new' ? null : editing}
          pending={pending}
          error={formError}
          onClose={() => setEditing(null)}
          onSave={(fd) => run(saveRole, fd, () => setEditing(null))}
        />
      ) : null}

      {confirmDelete ? (
        <Modal onClose={pending ? () => undefined : () => setConfirmDelete(null)} showClose={!pending}>
          <div className="eyebrow lifecycle-danger-text">Delete role</div>
          <h2>Delete “{confirmDelete.name}”?</h2>
          <p className="modal-muted">
            {confirmDelete.staffCount
              ? `${confirmDelete.staffCount} staff still have this role. Give them another role first.`
              : 'Nobody has this role. Deleting it cannot be undone.'}
          </p>
          {formError ? <Notice tone="error">{formError}</Notice> : null}
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={() => setConfirmDelete(null)} disabled={pending}>
              Cancel
            </button>
            <button
              type="button"
              className="button lifecycle-danger"
              disabled={pending || confirmDelete.staffCount > 0}
              onClick={() => {
                const fd = new FormData()
                fd.set('roleId', confirmDelete.id)
                run(deleteRole, fd, () => setConfirmDelete(null))
              }}
            >
              {pending ? 'Deleting…' : 'Delete role'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}

function RoleEditor({
  role,
  pending,
  error,
  onClose,
  onSave,
}: {
  role: StaffRole | null
  pending: boolean
  error: string
  onClose: () => void
  onSave: (fd: FormData) => void
}) {
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [perms, setPerms] = useState<AdminPermissions>(role?.permissions ?? { ...NO_PERMISSIONS })

  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending} className="role-editor-modal">
      <div className="eyebrow orange-text">{role ? 'Edit role' : 'New role'}</div>
      <h2>{role ? role.name : 'Create a role'}</h2>
      <p className="modal-muted">Choose what this role can do in each part of the admin portal.</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form
        className="settings-form"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData()
          if (role) fd.set('roleId', role.id)
          fd.set('name', role?.isSystem ? role.name : name)
          fd.set('description', description)
          fd.set('permissions', JSON.stringify(perms))
          onSave(fd)
        }}
      >
        <div className="settings-grid">
          <div className="settings-field">
            <label className="settings-label" htmlFor="role-name">Role name</label>
            <input
              id="role-name"
              value={role?.isSystem ? role.name : name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={60}
              disabled={pending || role?.isSystem}
              placeholder="e.g. Admissions Clerk"
            />
            {role?.isSystem ? <span className="settings-hint">Ready-made role names cannot be changed.</span> : null}
          </div>
          <div className="settings-field">
            <label className="settings-label" htmlFor="role-desc">
              Description <span className="settings-optional">optional</span>
            </label>
            <input id="role-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} disabled={pending} />
          </div>
        </div>
        <table className="perm-matrix">
          <thead>
            <tr>
              <th>Section</th>
              {LEVELS.map((l) => (
                <th key={l}>{LEVEL_LABEL[l]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ADMIN_SECTIONS.map((s) => (
              <tr key={s.key}>
                <th scope="row">
                  <strong>{s.label}</strong>
                  <small>{s.hint}</small>
                </th>
                {LEVELS.map((l) => {
                  const blocked = SUPER_ADMIN_ONLY.includes(s.key) && l === 'manage'
                  return (
                    <td key={l}>
                      <label className={`perm-choice${perms[s.key] === l ? ' is-on' : ''}${blocked ? ' is-blocked' : ''}`} title={blocked ? 'Only Super Admins can change this' : undefined}>
                        <input
                          type="radio"
                          name={`perm-${s.key}`}
                          checked={perms[s.key] === l}
                          disabled={pending || blocked}
                          onChange={() => setPerms((p) => ({ ...p, [s.key]: l }))}
                          aria-label={`${s.label}: ${LEVEL_LABEL[l]}`}
                        />
                      </label>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="settings-hint">“View & change” on College settings and Staff &amp; roles is reserved for Super Admins.</p>
        <div className="modal-actions">
          <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={pending}>
            {pending ? 'Saving…' : role ? 'Save role' : 'Create role'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
