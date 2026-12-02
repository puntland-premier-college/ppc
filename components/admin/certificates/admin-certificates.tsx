'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatGrid } from '@/components/shared/stat-grid'
import { issueCertificate } from '@/lib/admin/certificate-actions'
import {
  awardLabel,
  formatLongDate,
  type CertificateRecord,
  type EligibleEnrollment,
} from '@/lib/certificates/shared'

const usd = (v: number) => `USD ${v.toFixed(2)}`

export function AdminCertificates({
  certificates,
  eligible,
  today,
}: {
  certificates: CertificateRecord[]
  eligible: EligibleEnrollment[]
  today: string
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | 'issued' | 'revoked'>('all')
  const [issueFor, setIssueFor] = useState<string | null>(null)

  const issuedCount = certificates.filter((c) => c.status === 'issued').length
  const revokedCount = certificates.length - issuedCount

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return certificates.filter((c) => {
      if (status !== 'all' && c.status !== status) return false
      if (!q) return true
      return [c.number, c.studentName, c.studentNumber, c.programCode, c.programName, c.verificationCode]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [certificates, query, status])

  return (
    <>
      <StatGrid
        className="student-admin-stats"
        items={[
          { label: 'Issued', value: String(issuedCount) },
          { label: 'Ready to issue', value: String(eligible.length) },
          { label: 'Revoked', value: String(revokedCount) },
          { label: 'Total on record', value: String(certificates.length) },
        ]}
      />

      <section className="certificates-ready">
        <div className="certificates-ready-head">
          <div>
            <h2>Ready to issue</h2>
            <p className="reports-muted">
              Students whose program enrollment is marked <strong>Completed</strong> and who have no certificate yet.
              Mark an enrollment Completed from the student&apos;s page.
            </p>
          </div>
        </div>
        {eligible.length ? (
          <div className="managed-student-table-wrap">
            <table className="managed-student-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Program</th>
                  <th>Completed</th>
                  <th>Balance</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {eligible.map((e) => (
                  <tr key={e.enrollmentId}>
                    <td>
                      <Link className="text-link" href={`/admin/students/${encodeURIComponent(e.studentNumber)}`}>
                        <strong>{e.studentName}</strong>
                      </Link>
                      <small className="finance-sub">{e.studentNumber}</small>
                    </td>
                    <td>
                      <strong>{e.programCode}</strong>
                      <small className="finance-sub">{e.programName}</small>
                    </td>
                    <td>{e.completedAt ? formatLongDate(e.completedAt.slice(0, 10)) : '—'}</td>
                    <td>
                      {e.balance > 0 ? (
                        <span className="finance-overdue-text">
                          <strong>{usd(e.balance)}</strong> owed
                        </span>
                      ) : (
                        <span className="certificates-clear">Cleared</span>
                      )}
                    </td>
                    <td className="certificates-row-action">
                      <button
                        type="button"
                        className="button"
                        disabled={e.studentArchived}
                        title={e.studentArchived ? 'Restore the account first' : undefined}
                        onClick={() => setIssueFor(e.enrollmentId)}
                      >
                        Issue certificate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="finance-empty">Nobody is waiting for a certificate.</p>
        )}
      </section>

      <section className="certificates-list">
        <h2>Issued certificates</h2>
        <div className="admin-student-filters certificates-filters">
          <input
            type="search"
            aria-label="Search certificates"
            placeholder="Search name, student ID, certificate no. or code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status">
            <option value="all">All</option>
            <option value="issued">Issued</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>
        {visible.length ? (
          <div className="managed-student-table-wrap">
            <table className="managed-student-table">
              <thead>
                <tr>
                  <th>Certificate</th>
                  <th>Student</th>
                  <th>Award</th>
                  <th>Issued</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.number}</strong>
                      <small className="finance-sub">Code {c.verificationCode}</small>
                    </td>
                    <td>
                      <strong>{c.studentName}</strong>
                      <small className="finance-sub">{c.studentNumber}</small>
                    </td>
                    <td>
                      <strong>{c.programCode}</strong>
                      <small className="finance-sub">{awardLabel(c.programType)}</small>
                    </td>
                    <td>{formatLongDate(c.issuedDate)}</td>
                    <td>
                      <span className={`result-status ${c.status === 'revoked' ? 'voided' : 'paid'}`}>
                        {c.status === 'revoked' ? 'Revoked' : 'Issued'}
                      </span>
                      {c.overrideReason ? <small className="finance-sub">Balance override</small> : null}
                    </td>
                    <td>
                      <Link className="text-link" href={`/admin/certificates/${c.id}`}>
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="finance-empty">
            {certificates.length ? 'No certificates match your search.' : 'No certificates issued yet.'}
          </p>
        )}
      </section>

      {issueFor ? (
        <IssueModal
          enrollment={eligible.find((e) => e.enrollmentId === issueFor)!}
          today={today}
          onClose={() => setIssueFor(null)}
          onIssued={(id) => {
            setIssueFor(null)
            router.push(`/admin/certificates/${id}?issued=1`)
          }}
        />
      ) : null}
    </>
  )
}

function IssueModal({
  enrollment,
  today,
  onClose,
  onIssued,
}: {
  enrollment: EligibleEnrollment
  today: string
  onClose: () => void
  onIssued: (id: string) => void
}) {
  const [issuedDate, setIssuedDate] = useState(today)
  const [override, setOverride] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const owes = enrollment.balance > 0
  const canSubmit = confirm && (!owes || override.trim().length >= 5) && Boolean(issuedDate)

  function submit() {
    setError('')
    const fd = new FormData()
    fd.set('enrollmentId', enrollment.enrollmentId)
    fd.set('issuedDate', issuedDate)
    if (owes) fd.set('overrideReason', override)
    startTransition(async () => {
      const result = await issueCertificate(fd)
      if (!result.ok) {
        setError(result.message)
        return
      }
      onIssued(result.id)
    })
  }

  return (
    <Modal onClose={pending ? () => undefined : onClose} showClose={!pending}>
      <div className="eyebrow orange-text">Issue certificate</div>
      <h2>{enrollment.studentName}</h2>
      <p className="modal-muted">
        {enrollment.studentNumber} · {enrollment.programCode} — {enrollment.programName}
      </p>

      {owes ? (
        <Notice tone="error">
          This student still owes {usd(enrollment.balance)}. College policy is to clear fees first. To issue anyway,
          give the reason (for example an approved payment plan). It is recorded with the certificate.
        </Notice>
      ) : (
        <Notice tone="success">Fees cleared. The program enrollment is completed.</Notice>
      )}

      <label className="student-enrollment-select">
        Date of issue
        <input type="date" value={issuedDate} max={today} onChange={(e) => setIssuedDate(e.target.value)} disabled={pending} />
      </label>

      {owes ? (
        <label className="student-enrollment-select">
          Override reason (required)
          <textarea
            rows={3}
            maxLength={500}
            value={override}
            onChange={(e) => setOverride(e.target.value)}
            placeholder="e.g. Payment plan approved by the Dean, 1 Dec 2026"
            disabled={pending}
          />
        </label>
      ) : null}

      <label className="certificates-confirm">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} disabled={pending} />
        <span>
          I checked the student&apos;s name and program. The name is printed exactly as{' '}
          <strong>{enrollment.studentName}</strong>.
        </span>
      </label>

      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="modal-actions">
        <button type="button" className="outline-button" onClick={onClose} disabled={pending}>
          Cancel
        </button>
        <button type="button" className="button" onClick={submit} disabled={pending || !canSubmit} aria-busy={pending}>
          {pending ? 'Issuing…' : 'Issue certificate'}
        </button>
      </div>
    </Modal>
  )
}
