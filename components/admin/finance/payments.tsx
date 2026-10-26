'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import { PaymentFormModal } from '@/components/admin/finance/payment-form-modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import {
  ADMIN_CONFIRMED_LABEL,
  displayPaymentProvider,
  isAdminConfirmedPaymentReference,
  type PaymentFormOptions,
} from '@/lib/admin/payment-shared'
import { formatMoney } from '@/lib/format'
import type { Payment } from '@/types'

export function AdminPayments({
  payments,
  options,
  loadError,
}: {
  payments: Payment[]
  options: PaymentFormOptions
  loadError?: string | null
}) {
  const [query, setQuery] = useState('')
  const [method, setMethod] = useState('All')
  const [status, setStatus] = useState('All')
  const [modal, setModal] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )

  const filtered = useMemo(
    () =>
      payments.filter((item) => {
        if (method !== 'All' && item.method !== method) return false
        if (status !== 'All' && item.status !== status) return false
        const haystack =
          `${item.id} ${item.reference} ${item.studentId} ${item.studentName || ''} ${item.invoiceId} ${item.invoiceNumber || ''}`.toLowerCase()
        return haystack.includes(query.toLowerCase())
      }),
    [payments, query, method, status],
  )

  const stats = useMemo(() => {
    const successful = payments.filter((item) => item.status === 'Successful').length
    const pendingCount = payments.filter(
      (item) => item.status === 'Pending' || item.status === 'Processing',
    ).length
    const failed = payments.filter((item) => item.status === 'Failed').length
    const settledAmount = payments
      .filter((item) => item.status === 'Successful')
      .reduce((sum, item) => sum + item.amount, 0)
    return [
      { label: 'Total Payments', value: String(payments.length) },
      { label: 'Successful', value: String(successful) },
      { label: 'Pending / Processing', value: String(pendingCount) },
      { label: 'Successful volume', value: formatMoney(settledAmount) },
      { label: 'Failed', value: String(failed) },
    ]
  }, [payments])

  function clearFilters() {
    setQuery('')
    setMethod('All')
    setStatus('All')
  }

  return (
    <>
      <section className="dashboard-content finance-admin-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Payments"
          description="Record office payments and review settled transactions against invoices."
        >
          <button
            type="button"
            className="button"
            onClick={() => {
              setModal(true)
              setNotice(null)
            }}
          >
            + Record Payment
          </button>
        </PageHeader>
        <FinanceSubNav />
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid className="student-admin-stats" items={stats} />
        <div className="admin-student-filters enrollment-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search student, invoice, or reference"
            label="Search payments"
          />
          <select
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            aria-label="Filter by method"
          >
            <option value="All">All methods</option>
            <option value="Sahal">Sahal</option>
            <option value="Zaad">Zaad</option>
            <option value="EVC Plus">EVC Plus</option>
          </select>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by status"
          >
            <option value="All">All</option>
            <option value="Successful">Successful</option>
            <option value="Pending">Pending</option>
            <option value="Processing">Processing</option>
            <option value="Failed">Failed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <button type="button" className="outline-button" onClick={clearFilters}>
            Clear Filters
          </button>
        </div>
        <div className="managed-student-table-wrap">
          <table className="managed-student-table finance-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Student</th>
                <th>Invoice</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Provider</th>
                <th>Reference</th>
                <th>Confirmation</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10}>
                    {loadError
                      ? 'Payments are unavailable until Cloud grants are applied.'
                      : payments.length === 0
                        ? 'No payments yet. Record a payment against an unpaid invoice.'
                        : 'No payments match the current filters.'}
                  </td>
                </tr>
              ) : (
                filtered.map((payment) => {
                  const adminConfirmed = isAdminConfirmedPaymentReference(
                    payment.reference,
                  )
                  return (
                  <tr key={payment.id}>
                    <td>{payment.completedAt || payment.createdAt}</td>
                    <td>
                      <strong>{payment.studentName || '—'}</strong>
                      <div className="enrollment-id">{payment.studentId}</div>
                    </td>
                    <td>
                      <Link
                        className="text-link"
                        href={`/admin/finance/invoices/${payment.invoiceId}`}
                      >
                        {payment.invoiceNumber || payment.invoiceId.slice(0, 8)}
                      </Link>
                    </td>
                    <td>{formatMoney(payment.amount, payment.currency)}</td>
                    <td>{payment.method}</td>
                    <td>
                      {displayPaymentProvider(payment.reference, payment.provider)}
                    </td>
                    <td>{payment.reference}</td>
                    <td>
                      {adminConfirmed ? (
                        <StatusBadge
                          status={ADMIN_CONFIRMED_LABEL}
                          variant="result-status"
                        />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <StatusBadge status={payment.status} variant="result-status" />
                    </td>
                    <td>
                      <Link className="text-link" href={`/admin/finance/payments/${payment.id}`}>
                        View
                      </Link>
                    </td>
                  </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modal ? (
        <PaymentFormModal
          options={options}
          onClose={() => setModal(false)}
          onSaved={(result) => {
            setModal(false)
            setNotice({
              tone: 'success',
              text: result.paymentReference
                ? `${result.message} (${result.paymentReference})`
                : result.message,
            })
          }}
        />
      ) : null}
    </>
  )
}

export function AdminPaymentDetails({
  payment,
  loadError,
}: {
  payment: Payment
  loadError?: string | null
}) {
  return (
    <section className="dashboard-content finance-admin-page">
      <Link className="back-course-link" href="/admin/finance/payments">
        ← Back to Payments
      </Link>
      <header className="admin-student-detail-header">
        <div>
          <div className="eyebrow orange-text">Payment profile</div>
          <h1>{payment.reference}</h1>
          <p>
            {payment.studentName || payment.studentId} ·{" "}
            {payment.invoiceNumber || payment.invoiceId} ·{" "}
            {formatMoney(payment.amount, payment.currency)}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            <StatusBadge status={payment.status} variant="result-status" />
            {isAdminConfirmedPaymentReference(payment.reference) ? (
              <StatusBadge status={ADMIN_CONFIRMED_LABEL} variant="result-status" />
            ) : null}
          </div>
        </div>
      </header>
      <FinanceSubNav />
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      <div className="exam-detail-grid">
        <section className="admin-panel">
          <div className="eyebrow">Payment information</div>
          <h2>Payment Details</h2>
          <dl className="profile-detail-list">
            <div>
              <dt>Payment ID</dt>
              <dd>{payment.id}</dd>
            </div>
            <div>
              <dt>Reference</dt>
              <dd>{payment.reference}</dd>
            </div>
            <div>
              <dt>Student</dt>
              <dd>
                {payment.studentName || '—'} ({payment.studentId})
              </dd>
            </div>
            <div>
              <dt>Invoice</dt>
              <dd>
                <Link className="text-link" href={`/admin/finance/invoices/${payment.invoiceId}`}>
                  {payment.invoiceNumber || payment.invoiceId}
                </Link>
              </dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>{formatMoney(payment.amount, payment.currency)}</dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd>{payment.method}</dd>
            </div>
            <div>
              <dt>Provider</dt>
              <dd>
                {displayPaymentProvider(payment.reference, payment.provider)}
              </dd>
            </div>
            <div>
              <dt>Confirmation</dt>
              <dd>
                {isAdminConfirmedPaymentReference(payment.reference) ? (
                  <>
                    <StatusBadge
                      status={ADMIN_CONFIRMED_LABEL}
                      variant="result-status"
                    />
                    <div className="enrollment-id" style={{ marginTop: 6 }}>
                      An administrator recorded this payment after verifying funds
                      offline. It was not confirmed by a Sahal, Zaad, EVC Plus, or
                      Waafi API. Custom references without the ADMIN-PAY- prefix
                      cannot be identified as manual after reload.
                    </div>
                  </>
                ) : (
                  <span className="enrollment-id">
                    Not identified as an auto-generated admin manual payment
                    (ADMIN-PAY-*). Provider-confirmed status is not asserted here.
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <StatusBadge status={payment.status} variant="result-status" />
              </dd>
            </div>
            <div>
              <dt>Initiated</dt>
              <dd>{payment.createdAt}</dd>
            </div>
            <div>
              <dt>Completed</dt>
              <dd>{payment.completedAt || '—'}</dd>
            </div>
            <div>
              <dt>Settled</dt>
              <dd>{payment.settledAt || '—'}</dd>
            </div>
            {payment.failureReason ? (
              <div>
                <dt>Failure reason</dt>
                <dd>{payment.failureReason}</dd>
              </div>
            ) : null}
          </dl>
          <p className="modal-muted" style={{ marginTop: 14 }}>
            Invoice balances are updated only through settle_successful_payment. This
            screen does not call Waafi or other payment providers.
          </p>
        </section>
      </div>
    </section>
  )
}
