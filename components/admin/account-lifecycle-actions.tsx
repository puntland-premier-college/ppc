'use client'

import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import {
  archiveAccount,
  checkAccountDeleteBlockers,
  deleteAccount,
  restoreAccount,
} from '@/lib/admin/account-lifecycle-actions'
import type { AccountKind } from '@/lib/admin/account-lifecycle'

type Dialog = null | 'archive' | 'restore' | 'delete'

/** Archive / Restore / Delete permanently buttons with their confirmation dialogs. */
export function AccountLifecycleActions({
  kind,
  number,
  name,
  archived,
  onNotice,
}: {
  kind: AccountKind
  number: string
  name: string
  archived: boolean
  onNotice: (message: string) => void
}) {
  const router = useRouter()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [blockers, setBlockers] = useState<{ item: string; total: number }[] | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const who = kind === 'student' ? 'student' : 'instructor'
  const listPath = kind === 'student' ? '/admin/students' : '/admin/instructors'

  function open(next: Dialog) {
    setError('')
    setConfirmation('')
    setBlockers(null)
    setDialog(next)
    if (next === 'delete') {
      setChecking(true)
      startTransition(async () => {
        const result = await checkAccountDeleteBlockers(kind, number)
        setChecking(false)
        if (!result.ok) setError(result.message)
        else setBlockers(result.blockers)
      })
    }
  }

  function close() {
    if (!pending) setDialog(null)
  }

  function runArchive(archive: boolean) {
    setError('')
    startTransition(async () => {
      const result = archive ? await archiveAccount(kind, number) : await restoreAccount(kind, number)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setDialog(null)
      onNotice(result.message)
      router.refresh()
    })
  }

  function runDelete() {
    setError('')
    startTransition(async () => {
      const result = await deleteAccount(kind, number, confirmation)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setDialog(null)
      router.push(`${listPath}?deleted=${encodeURIComponent(number)}`)
    })
  }

  const canDelete = blockers !== null && blockers.length === 0
  const confirmed = confirmation.trim().toUpperCase() === number.toUpperCase()

  return (
    <>
      {archived ? (
        <button className="outline-button lifecycle-button" type="button" onClick={() => open('restore')}>
          <ArchiveRestore aria-hidden="true" /> Restore
        </button>
      ) : (
        <button className="outline-button lifecycle-button" type="button" onClick={() => open('archive')}>
          <Archive aria-hidden="true" /> Archive
        </button>
      )}
      <button className="outline-button lifecycle-button danger-outline" type="button" onClick={() => open('delete')}>
        <Trash2 aria-hidden="true" /> Delete
      </button>

      {dialog === 'archive' ? (
        <Modal onClose={close} showClose={!pending}>
          <div className="eyebrow orange-text">Archive {who}</div>
          <h2>Archive {name}?</h2>
          <ul className="lifecycle-points">
            <li>{name} can no longer sign in to the {who} portal.</li>
            <li>The account is hidden from the default {who} list (use the “Archived” filter to find it).</li>
            <li>All records are kept: registration, documents, {kind === 'student' ? 'enrollments, grades and payments' : 'courses and teaching history'}.</li>
            <li>You can restore the account at any time.</li>
          </ul>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button className="outline-button" type="button" onClick={close} disabled={pending}>
              Cancel
            </button>
            <button className="button" type="button" onClick={() => runArchive(true)} disabled={pending}>
              {pending ? 'Archiving…' : `Archive ${who}`}
            </button>
          </div>
        </Modal>
      ) : null}

      {dialog === 'restore' ? (
        <Modal onClose={close} showClose={!pending}>
          <div className="eyebrow orange-text">Restore {who}</div>
          <h2>Restore {name}?</h2>
          <p className="modal-muted">
            The account becomes Active again and {name} can sign in to the {who} portal.
          </p>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button className="outline-button" type="button" onClick={close} disabled={pending}>
              Cancel
            </button>
            <button className="button" type="button" onClick={() => runArchive(false)} disabled={pending}>
              {pending ? 'Restoring…' : 'Restore account'}
            </button>
          </div>
        </Modal>
      ) : null}

      {dialog === 'delete' ? (
        <Modal onClose={close} showClose={!pending}>
          <div className="eyebrow lifecycle-danger-text">Delete permanently</div>
          <h2>Delete {name}?</h2>
          {checking ? <p className="modal-muted">Checking the account’s records…</p> : null}
          {blockers && blockers.length > 0 ? (
            <>
              <p className="modal-muted">
                This {who} has records that must be kept, so the account cannot be deleted:
              </p>
              <ul className="lifecycle-points">
                {blockers.map((b) => (
                  <li key={b.item}>
                    {b.total} {b.item}
                  </li>
                ))}
              </ul>
              <p className="modal-muted">Archive the account instead: it locks sign-in and keeps the history.</p>
            </>
          ) : null}
          {canDelete ? (
            <>
              <p className="modal-muted">
                Use this only for an account created by mistake. It permanently removes the login, profile,
                registration record, uploaded documents{kind === 'student' ? ' and program enrollment' : ''}.
                This cannot be undone.
              </p>
              <label className="lifecycle-confirm">
                Type <strong>{number}</strong> to confirm
                <input
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={pending}
                />
              </label>
            </>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button className="outline-button" type="button" onClick={close} disabled={pending && !checking}>
              {canDelete ? 'Cancel' : 'Close'}
            </button>
            {blockers && blockers.length > 0 && !archived ? (
              <button className="button" type="button" onClick={() => open('archive')}>
                Archive instead
              </button>
            ) : null}
            {canDelete ? (
              <button
                className="button lifecycle-danger"
                type="button"
                onClick={runDelete}
                disabled={!confirmed || pending}
              >
                {pending ? 'Deleting…' : 'Delete permanently'}
              </button>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </>
  )
}
