'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getInvoice } from '@/data/invoices'
import { payments as seedPayments } from '@/data/payments'
import { resolveProgramName, resolveStudentName } from '@/data/resolve'
import { formatMoney } from '@/lib/format'
import type { Payment } from '@/types'

export function AdminPayments() {
  const [query, setQuery] = useState('')
  const [method, setMethod] = useState('All')
  const [status, setStatus] = useState('All')
  const rows = seedPayments

  const filtered = rows.filter(
    (item) =>
      (method === 'All' || item.method === method) &&
      (status === 'All' || item.status === status) &&
      `${item.id} ${item.reference} ${resolveStudentName(item.studentId)} ${item.invoiceId}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  )

  const stats = useMemo(
    () => ({
      total: rows.length,
      successful: rows.filter((item) => item.status === 'Successful').length,
      pending: rows.filter((item) => item.status === 'Pending' || item.status === 'Processing').length,
      failed: rows.filter((item) => item.status === 'Failed').length,
    }),
    [rows],
  )

  return (
    <section className="dashboard-content finance-admin-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Finance administration"
        title="Payments"
        description="View and monitor student payment transactions."
      />
      <FinanceSubNav />
      <StatGrid
        className="student-admin-stats"
        items={[
          { label: 'Total Payments', value: String(stats.total) },
          { label: 'Successful', value: String(stats.successful) },
          { label: 'Pending', value: String(stats.pending) },
          { label: 'Failed', value: String(stats.failed) },
        ]}
      />
      <div className="admin-student-filters enrollment-filters">
        <SearchInput value={query} onChange={setQuery} placeholder="Search student, invoice, or reference" label="Search payments" />
        <select value={method} onChange={(event) => setMethod(event.target.value)} aria-label="Filter by method">
          <option>All</option>
          <option>Sahal</option>
          <option>Zaad</option>
          <option>EVC Plus</option>
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
          <option>All</option>
          <option>Successful</option>
          <option>Pending</option>
          <option>Processing</option>
          <option>Failed</option>
          <option>Cancelled</option>
        </select>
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
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((payment) => {
              const invoice = getInvoice(payment.invoiceId)
              return (
                <tr key={payment.id}>
                  <td>{payment.completedAt || payment.createdAt}</td>
                  <td>
                    <strong>{resolveStudentName(payment.studentId)}</strong>
                    <div className="enrollment-id">{payment.studentId}</div>
                  </td>
                  <td>{payment.invoiceId}</td>
                  <td>{formatMoney(payment.amount)}</td>
                  <td>{payment.method}</td>
                  <td>{payment.provider}</td>
                  <td>{payment.reference}</td>
                  <td>
                    <StatusBadge status={payment.status} variant="result-status" />
                  </td>
                  <td>
                    <Link className="text-link" href={`/admin/finance/payments/${payment.id}`}>
                      View
                    </Link>
                    {invoice && (
                      <span className="enrollment-id">{resolveProgramName(invoice.programId)}</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function AdminPaymentDetails({ payment }: { payment: Payment }) {
  const invoice = getInvoice(payment.invoiceId)
  return (
    <section className="dashboard-content finance-admin-page">
      <Link className="back-course-link" href="/admin/finance/payments">
        ← Back to Payments
      </Link>
      <header className="admin-student-detail-header">
        <div>
          <div className="eyebrow orange-text">Payment profile</div>
          <h1>{payment.id}</h1>
          <p>
            {resolveStudentName(payment.studentId)} · {payment.reference} · {formatMoney(payment.amount)}
          </p>
          <StatusBadge status={payment.status} variant="result-status" />
        </div>
      </header>
      <FinanceSubNav />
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
              <dt>Student</dt>
              <dd>
                {resolveStudentName(payment.studentId)} ({payment.studentId})
              </dd>
            </div>
            <div>
              <dt>Invoice</dt>
              <dd>{payment.invoiceId}</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>{formatMoney(payment.amount, payment.currency)}</dd>
            </div>
            <div>
              <dt>Currency</dt>
              <dd>{payment.currency}</dd>
            </div>
            <div>
              <dt>Payment Method</dt>
              <dd>{payment.method}</dd>
            </div>
            <div>
              <dt>Provider</dt>
              <dd>{payment.provider}</dd>
            </div>
            <div>
              <dt>Transaction Reference</dt>
              <dd>{payment.providerTransactionId}</dd>
            </div>
            <div>
              <dt>Merchant Reference</dt>
              <dd>{payment.merchantReference}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{payment.status}</dd>
            </div>
            <div>
              <dt>Created At</dt>
              <dd>{payment.createdAt}</dd>
            </div>
            <div>
              <dt>Completed At</dt>
              <dd>{payment.completedAt || '—'}</dd>
            </div>
            {invoice && (
              <div>
                <dt>Program</dt>
                <dd>{resolveProgramName(invoice.programId)}</dd>
              </div>
            )}
          </dl>
          <p className="panel-muted" style={{ marginTop: 14 }}>
            Demo data only. Waafi is not connected in this phase.
          </p>
        </section>
      </div>
    </section>
  )
}
