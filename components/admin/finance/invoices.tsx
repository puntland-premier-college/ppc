'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import { InvoiceDetailModal, PaymentFlowModal } from '@/components/student/finance/payment-modals'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { invoices as seedInvoices } from '@/data/invoices'
import { getPaymentsForInvoice, payments as seedPayments } from '@/data/payments'
import { resolveProgramName, resolveStudentName } from '@/data/resolve'
import { formatMoney } from '@/lib/format'
import type { Invoice, Payment, Receipt } from '@/types'

export function AdminInvoices() {
  const [rows, setRows] = useState(() => seedInvoices.map((item) => ({ ...item })))
  const [payments, setPayments] = useState(() => seedPayments.map((item) => ({ ...item })))
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [program, setProgram] = useState('All')
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null)
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null)
  const [notice, setNotice] = useState('')

  const filtered = rows.filter(
    (item) =>
      (status === 'All' || item.status === status) &&
      (program === 'All' || item.programId === program) &&
      `${item.id} ${resolveStudentName(item.studentId)} ${item.studentId} ${resolveProgramName(item.programId)}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  )

  const stats = useMemo(() => {
    const totalInvoiced = rows.reduce((sum, item) => sum + item.total, 0)
    const totalPaid = rows.reduce((sum, item) => sum + item.amountPaid, 0)
    const outstanding = rows.reduce((sum, item) => sum + item.balance, 0)
    const overdue = rows.filter((item) => item.status === 'Overdue').length
    return { totalInvoiced, totalPaid, outstanding, overdue }
  }, [rows])

  const onPaymentSuccess = (payment: Payment, _receipt: Receipt, updatedInvoice: Invoice) => {
    setRows((current) => current.map((item) => (item.id === updatedInvoice.id ? updatedInvoice : item)))
    setPayments((current) => [payment, ...current])
    setNotice(`Recorded demo payment ${payment.reference}.`)
  }

  return (
    <>
      <section className="dashboard-content finance-admin-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Invoices"
          description="Manage student invoices and outstanding balances."
        />
        <FinanceSubNav />
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats"
          items={[
            { label: 'Total Invoiced', value: formatMoney(stats.totalInvoiced) },
            { label: 'Total Paid', value: formatMoney(stats.totalPaid) },
            { label: 'Outstanding', value: formatMoney(stats.outstanding) },
            { label: 'Overdue', value: String(stats.overdue) },
          ]}
        />
        <div className="admin-student-filters enrollment-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search invoice, student, or ID" label="Search invoices" />
          <select value={program} onChange={(event) => setProgram(event.target.value)} aria-label="Filter by program">
            <option value="All">All Programs</option>
            <option value="BCS">Bachelor of Computer Science</option>
            <option value="BBA">Bachelor of Business Administration</option>
            <option value="DBA">Diploma in Business Administration</option>
            <option value="GDS">Graphic Design Short Course</option>
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Pending</option>
            <option>Partially Paid</option>
            <option>Paid</option>
            <option>Overdue</option>
            <option>Cancelled</option>
          </select>
        </div>
        <div className="managed-student-table-wrap">
          <table className="managed-student-table finance-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Student</th>
                <th>Program</th>
                <th>Amount</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((invoice) => (
                <tr key={invoice.id}>
                  <td>
                    <strong>{invoice.id}</strong>
                    <div className="enrollment-id">{invoice.description}</div>
                  </td>
                  <td>
                    <strong>{resolveStudentName(invoice.studentId)}</strong>
                    <div className="enrollment-id">{invoice.studentId}</div>
                  </td>
                  <td>{resolveProgramName(invoice.programId)}</td>
                  <td>{formatMoney(invoice.total)}</td>
                  <td>{formatMoney(invoice.amountPaid)}</td>
                  <td>{formatMoney(invoice.balance)}</td>
                  <td>{invoice.dueDate}</td>
                  <td>
                    <StatusBadge status={invoice.status} />
                  </td>
                  <td>
                    <Link className="text-link" href={`/admin/finance/invoices/${invoice.id}`}>
                      View
                    </Link>
                    {invoice.balance > 0 && (
                      <button type="button" className="text-link" onClick={() => setPayInvoice(invoice)}>
                        Record Payment
                      </button>
                    )}
                    <button type="button" className="text-link" onClick={() => setViewInvoice(invoice)}>
                      History
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {viewInvoice && (
        <InvoiceDetailModal
          invoice={viewInvoice}
          payments={payments.filter((item) => item.invoiceId === viewInvoice.id)}
          onClose={() => setViewInvoice(null)}
        />
      )}
      {payInvoice && (
        <PaymentFlowModal
          invoice={payInvoice}
          onClose={() => setPayInvoice(null)}
          onSuccess={onPaymentSuccess}
        />
      )}
    </>
  )
}

export function AdminInvoiceDetails({ invoice: initial }: { invoice: Invoice }) {
  const [invoice, setInvoice] = useState(initial)
  const [payments, setPayments] = useState(() => getPaymentsForInvoice(initial.id).map((item) => ({ ...item })))
  const [payOpen, setPayOpen] = useState(false)
  const [notice, setNotice] = useState('')

  return (
    <>
      <section className="dashboard-content finance-admin-page">
        <Link className="back-course-link" href="/admin/finance/invoices">
          ← Back to Invoices
        </Link>
        <header className="admin-student-detail-header">
          <div>
            <div className="eyebrow orange-text">Invoice profile</div>
            <h1>{invoice.id}</h1>
            <p>
              {resolveStudentName(invoice.studentId)} · {resolveProgramName(invoice.programId)} · {invoice.description}
            </p>
            <StatusBadge status={invoice.status} />
          </div>
          <div className="admin-course-actions">
            {invoice.balance > 0 && (
              <button type="button" className="button" onClick={() => setPayOpen(true)}>
                Record Payment
              </button>
            )}
            <button
              type="button"
              className="outline-button"
              onClick={() => {
                setInvoice((current) => ({
                  ...current,
                  amountPaid: current.total,
                  balance: 0,
                  status: 'Paid',
                }))
                setNotice('Marked as paid (mock only).')
              }}
            >
              Mark as Paid
            </button>
          </div>
        </header>
        <FinanceSubNav />
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats"
          items={[
            { label: 'Total', value: formatMoney(invoice.total) },
            { label: 'Paid', value: formatMoney(invoice.amountPaid) },
            { label: 'Balance', value: formatMoney(invoice.balance) },
            { label: 'Due Date', value: invoice.dueDate },
          ]}
        />
        <div className="exam-detail-grid">
          <section className="admin-panel">
            <div className="eyebrow">Invoice information</div>
            <h2>Invoice Information</h2>
            <dl className="profile-detail-list">
              <div>
                <dt>Invoice ID</dt>
                <dd>{invoice.id}</dd>
              </div>
              <div>
                <dt>Description</dt>
                <dd>{invoice.description}</dd>
              </div>
              <div>
                <dt>Invoice Date</dt>
                <dd>{invoice.invoiceDate}</dd>
              </div>
              <div>
                <dt>Enrollment</dt>
                <dd>{invoice.enrollmentId}</dd>
              </div>
              <div>
                <dt>Fee Structure</dt>
                <dd>{invoice.feeStructureId}</dd>
              </div>
            </dl>
          </section>
          <section className="admin-panel">
            <div className="eyebrow">Financial summary</div>
            <h2>Financial Summary</h2>
            <dl className="profile-detail-list">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatMoney(invoice.subtotal)}</dd>
              </div>
              <div>
                <dt>Discount</dt>
                <dd>{formatMoney(invoice.discount)}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{formatMoney(invoice.total)}</dd>
              </div>
              <div>
                <dt>Paid</dt>
                <dd>{formatMoney(invoice.amountPaid)}</dd>
              </div>
              <div>
                <dt>Balance</dt>
                <dd>{formatMoney(invoice.balance)}</dd>
              </div>
            </dl>
          </section>
        </div>
        <section className="admin-panel" style={{ marginTop: 18 }}>
          <div className="eyebrow">Payments</div>
          <h2>Payment History</h2>
          <div className="results-table-wrap">
            <table className="results-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{payment.completedAt || payment.createdAt}</td>
                    <td>{formatMoney(payment.amount)}</td>
                    <td>{payment.method}</td>
                    <td>{payment.reference}</td>
                    <td>
                      <StatusBadge status={payment.status} variant="result-status" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </section>
      {payOpen && (
        <PaymentFlowModal
          invoice={invoice}
          onClose={() => setPayOpen(false)}
          onSuccess={(payment, _receipt, updated) => {
            setInvoice(updated)
            setPayments((current) => [payment, ...current])
            setNotice(`Recorded demo payment ${payment.reference}.`)
            setPayOpen(false)
          }}
        />
      )}
    </>
  )
}
