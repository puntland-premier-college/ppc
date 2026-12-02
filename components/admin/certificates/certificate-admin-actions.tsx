'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { PrintCertificateButton } from '@/components/certificates/print-certificate-button'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { revokeCertificate } from '@/lib/admin/certificate-actions'

export function CertificateAdminActions({
  certificateId,
  number,
  revoked,
}: {
  certificateId: string
  number: string
  revoked: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, startTransition] = useTransition()

  function submit() {
    setError('')
    const fd = new FormData()
    fd.set('certificateId', certificateId)
    fd.set('reason', reason)
    startTransition(async () => {
      const result = await revokeCertificate(fd)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setOpen(false)
      setNotice(result.message)
      router.refresh()
    })
  }

  return (
    <div className="certificate-actions">
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {!revoked ? <PrintCertificateButton /> : null}
      {!revoked ? (
        <button
          type="button"
          className="outline-button lifecycle-button danger-outline"
          onClick={() => {
            setReason('')
            setError('')
            setOpen(true)
          }}
        >
          Revoke certificate
        </button>
      ) : null}

      {open ? (
        <Modal onClose={pending ? () => undefined : () => setOpen(false)} showClose={!pending}>
          <div className="eyebrow orange-text">Revoke certificate</div>
          <h2>Revoke {number}?</h2>
          <p className="modal-muted">
            The certificate stays on record but is marked REVOKED and fails public verification. This cannot be
            undone. A new certificate can be issued for the same enrollment afterwards.
          </p>
          <label className="student-enrollment-select">
            Reason (required)
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Name misspelled; re-issued as a new certificate"
              disabled={pending}
            />
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </button>
            <button
              type="button"
              className="button lifecycle-danger"
              onClick={submit}
              disabled={pending || reason.trim().length < 5}
            >
              {pending ? 'Revoking…' : 'Revoke'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
