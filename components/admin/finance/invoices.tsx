'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import { InvoiceFormModal } from '@/components/admin/finance/invoice-form-modal'
import { InvoiceGenerateModal } from '@/components/admin/finance/invoice-generate-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { setInvoiceStatus } from '@/lib/admin/invoice-actions'
import type {
  InvoiceFormOptions,
  InvoiceGenerationResult,
} from '@/lib/admin/invoice-shared'
import { formatMoney } from '@/lib/format'
import type { Invoice, InvoiceStatus, Payment } from '@/types'

function invoiceAmount(invoice: Invoice): number {
  return invoice.amount ?? invoice.total ?? 0
}

export function AdminInvoices({
  invoices,
  options,
  loadError,
}: {
  invoices: Invoice[]
  options: InvoiceFormOptions
  loadError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [program, setProgram] = useState('All Programs')
  const [modal, setModal] = useState<{ invoice?: Invoice } | null>(null)
  const [generateOpen, setGenerateOpen] = useState(false)
  const [generationSummary, setGenerationSummary] = useState<InvoiceGenerationResult | null>(null)
  const [statusAction, setStatusAction] = useState<{
    invoice: Invoice
    next: InvoiceStatus
    title: string
    body: string
  } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )

  const programFilterOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of invoices) {
      if (item.programName) names.add(item.programName)
    }
    for (const item of options.enrollments) {
      if (item.programName) names.add(item.programName)
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [invoices, options.enrollments])

  const filtered = useMemo(
    () =>
      invoices.filter((item) => {
        if (status !== 'All' && item.status !== status) return false
        if (program !== 'All Programs' && item.programName !== program) return false
        const haystack =
          `${item.invoiceNumber} ${item.id} ${item.studentId} ${item.studentName || ''} ${item.programId} ${item.programName || ''} ${item.description}`.toLowerCase()
        return haystack.includes(query.toLowerCase())
      }),
    [invoices, query, program, status],
  )

  const stats = useMemo(() => {
    const totalInvoiced = invoices.reduce((sum, item) => sum + invoiceAmount(item), 0)
    const totalPaid = invoices.reduce((sum, item) => sum + item.amountPaid, 0)
    const outstanding = invoices.reduce((sum, item) => sum + item.balance, 0)
    const overdue = invoices.filter((item) => item.status === 'Overdue').length
    return [
      { label: 'Total Invoiced', value: formatMoney(totalInvoiced) },
      { label: 'Total Paid', value: formatMoney(totalPaid) },
      { label: 'Outstanding', value: formatMoney(outstanding) },
      { label: 'Overdue', value: String(overdue) },
    ]
  }, [invoices])

  function clearFilters() {
    setQuery('')
    setProgram('All Programs')
    setStatus('All')
  }

  function openCancel(invoice: Invoice) {
    setStatusAction({
      invoice,
      next: 'Cancelled',
      title: 'Cancel this invoice?',
      body: `${invoice.invoiceNumber} will be marked Cancelled. This does not delete the record.`,
    })
  }

  function openOverdue(invoice: Invoice) {
    setStatusAction({
      invoice,
      next: 'Overdue',
      title: 'Mark invoice overdue?',
      body: `${invoice.invoiceNumber} will be marked Overdue.`,
    })
  }

  function handleStatusConfirm() {
    if (!statusAction) return
    const formData = new FormData()
    formData.set('id', statusAction.invoice.id)
    formData.set('status', statusAction.next)

    startTransition(async () => {
      const result = await setInvoiceStatus(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setStatusAction(null)
        return
      }
      setStatusAction(null)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content finance-admin-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Invoices"
          description="Generate school-fee invoices in bulk, or create a single invoice for exceptions."
        >
          <button
            type="button"
            className="button"
            onClick={() => {
              setGenerateOpen(true)
              setNotice(null)
            }}
          >
            Generate Invoices
          </button>
          <button
            type="button"
            className="outline-button"
            onClick={() => {
              setModal({})
              setNotice(null)
            }}
          >
            + New Invoice
          </button>
        </PageHeader>
        <FinanceSubNav />
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        {generationSummary ? (
          <Notice tone="success">
            {generationSummary.message} Fee: {generationSummary.feeName}. Created{' '}
            {generationSummary.createdCount}, skipped {generationSummary.skippedCount}, total{' '}
            {formatMoney(generationSummary.totalAmount, generationSummary.currency)}.
          </Notice>
        ) : null}
        <StatGrid className="student-admin-stats" items={stats} />
        <div className="admin-student-filters enrollment-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search invoice, student, or program"
            label="Search invoices"
          />
          <select
            aria-label="Filter by program"
            value={program}
            onChange={(event) => setProgram(event.target.value)}
          >
            <option>All Programs</option>
            {programFilterOptions.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="All">All</option>
            <option value="Draft">Draft</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Paid">Paid</option>
            <option value="Overdue">Overdue</option>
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
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    {loadError
                      ? 'Invoices are unavailable until Cloud grants are applied.'
                      : invoices.length === 0
                        ? 'No invoices yet. Create an invoice for a student enrollment.'
                        : 'No invoices match the current filters.'}
                  </td>
                </tr>
              ) : (
                filtered.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <strong>{invoice.invoiceNumber}</strong>
                      <div className="enrollment-id">{invoice.description}</div>
                    </td>
                    <td>
                      <strong>{invoice.studentName || '—'}</strong>
                      <div className="enrollment-id">{invoice.studentId}</div>
                    </td>
                    <td>
                      <strong>{invoice.programName || '—'}</strong>
                      <div className="enrollment-id">{invoice.programId}</div>
                    </td>
                    <td>
                      {formatMoney(invoiceAmount(invoice), invoice.currency)}
                      {invoice.discount ? (
                        <small className="finance-discount">−{formatMoney(invoice.discount, invoice.currency)} discount</small>
                      ) : null}
                    </td>
                    <td>{formatMoney(invoice.amountPaid, invoice.currency)}</td>
                    <td>{formatMoney(invoice.balance, invoice.currency)}</td>
                    <td>{invoice.dueDate}</td>
                    <td>
                      <StatusBadge status={invoice.status} />
                    </td>
                    <td>
                      <Link className="text-link" href={`/admin/finance/invoices/${invoice.id}`}>
                        View
                      </Link>
                      {invoice.status !== 'Cancelled' && invoice.status !== 'Paid' ? (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => {
                            setModal({ invoice })
                            setNotice(null)
                          }}
                        >
                          Edit
                        </button>
                      ) : null}
                      {invoice.status !== 'Cancelled' &&
                      invoice.status !== 'Paid' &&
                      invoice.status !== 'Overdue' ? (
                        <button
                          type="button"
                          className="text-link"
                          disabled={pending}
                          onClick={() => openOverdue(invoice)}
                        >
                          Mark Overdue
                        </button>
                      ) : null}
                      {invoice.status !== 'Cancelled' && invoice.status !== 'Paid' ? (
                        <button
                          type="button"
                          className="text-link"
                          disabled={pending}
                          onClick={() => openCancel(invoice)}
                        >
                          Cancel
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modal ? (
        <InvoiceFormModal
          invoice={modal.invoice}
          options={options}
          onClose={() => setModal(null)}
          onSaved={(result) => {
            setModal(null)
            setNotice({
              tone: 'success',
              text: result.invoiceNumber
                ? `${result.message} (${result.invoiceNumber})`
                : result.message,
            })
          }}
        />
      ) : null}

      {generateOpen ? (
        <InvoiceGenerateModal
          options={options}
          onClose={() => setGenerateOpen(false)}
          onGenerated={(result) => {
            setGenerateOpen(false)
            setGenerationSummary(result)
            setNotice(null)
          }}
        />
      ) : null}

      {statusAction ? (
        <Modal
          className="admin-course-form"
          onClose={pending ? () => undefined : () => setStatusAction(null)}
          showClose={!pending}
          labelledBy="invoice-status-title"
        >
          <div className="eyebrow orange-text">Confirm status change</div>
          <h2 id="invoice-status-title">{statusAction.title}</h2>
          <p>{statusAction.body}</p>
          <div className="modal-actions">
            <button
              type="button"
              className="outline-button"
              disabled={pending}
              onClick={() => setStatusAction(null)}
            >
              Cancel
            </button>
            <button type="button" className="button" disabled={pending} onClick={handleStatusConfirm}>
              {pending ? 'Updating…' : 'Confirm'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}

export function AdminInvoiceDetails({
  invoice,
  payments,
  options,
  paymentsError,
}: {
  invoice: Invoice
  payments: Payment[]
  options: InvoiceFormOptions
  paymentsError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [editOpen, setEditOpen] = useState(false)
  const [statusAction, setStatusAction] = useState<{
    next: InvoiceStatus
    title: string
    body: string
  } | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )

  function handleStatusConfirm() {
    if (!statusAction) return
    const formData = new FormData()
    formData.set('id', invoice.id)
    formData.set('status', statusAction.next)

    startTransition(async () => {
      const result = await setInvoiceStatus(formData)
      if (!result.ok) {
        setNotice({ tone: 'error', text: result.message })
        setStatusAction(null)
        return
      }
      setStatusAction(null)
      setNotice({ tone: 'success', text: result.message })
      router.refresh()
    })
  }

  const canEdit = invoice.status !== 'Cancelled' && invoice.status !== 'Paid'

  return (
    <>
      <section className="dashboard-content finance-admin-page">
        <Link className="back-course-link" href="/admin/finance/invoices">
          ← Back to Invoices
        </Link>
        <header className="admin-student-detail-header">
          <div>
            <div className="eyebrow orange-text">Invoice profile</div>
            <h1>{invoice.invoiceNumber}</h1>
            <p>
              {invoice.studentName || invoice.studentId} · {invoice.programName || invoice.programId}{' '}
              · {invoice.description}
            </p>
            <StatusBadge status={invoice.status} />
          </div>
          <div className="admin-course-actions">
            {canEdit ? (
              <button type="button" className="button" onClick={() => setEditOpen(true)}>
                Edit Invoice
              </button>
            ) : null}
            {canEdit && invoice.status !== 'Overdue' ? (
              <button
                type="button"
                className="outline-button"
                disabled={pending}
                onClick={() =>
                  setStatusAction({
                    next: 'Overdue',
                    title: 'Mark invoice overdue?',
                    body: `${invoice.invoiceNumber} will be marked Overdue.`,
                  })
                }
              >
                Mark Overdue
              </button>
            ) : null}
            {canEdit ? (
              <button
                type="button"
                className="outline-button"
                disabled={pending}
                onClick={() =>
                  setStatusAction({
                    next: 'Cancelled',
                    title: 'Cancel this invoice?',
                    body: `${invoice.invoiceNumber} will be marked Cancelled.`,
                  })
                }
              >
                Cancel Invoice
              </button>
            ) : null}
          </div>
        </header>
        <FinanceSubNav />
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <StatGrid
          className="student-admin-stats"
          items={[
            { label: 'Total', value: formatMoney(invoiceAmount(invoice), invoice.currency) },
            { label: 'Paid', value: formatMoney(invoice.amountPaid, invoice.currency) },
            { label: 'Balance', value: formatMoney(invoice.balance, invoice.currency) },
            { label: 'Due Date', value: invoice.dueDate },
          ]}
        />
        <div className="exam-detail-grid">
          <section className="admin-panel">
            <div className="eyebrow">Invoice information</div>
            <h2>Invoice Information</h2>
            <dl className="profile-detail-list">
              <div>
                <dt>Invoice number</dt>
                <dd>{invoice.invoiceNumber}</dd>
              </div>
              <div>
                <dt>Description</dt>
                <dd>{invoice.description}</dd>
              </div>
              <div>
                <dt>Issued</dt>
                <dd>{invoice.invoiceDate}</dd>
              </div>
              <div>
                <dt>Due date</dt>
                <dd>{invoice.dueDate}</dd>
              </div>
              <div>
                <dt>Enrollment</dt>
                <dd>{invoice.enrollmentId}</dd>
              </div>
              <div>
                <dt>Fee structure</dt>
                <dd>
                  {invoice.feeStructureName || invoice.feeStructureId || '—'}
                </dd>
              </div>
            </dl>
          </section>
          <section className="admin-panel">
            <div className="eyebrow">Student & program</div>
            <h2>Student & Program</h2>
            <dl className="profile-detail-list">
              <div>
                <dt>Student</dt>
                <dd>{invoice.studentName || '—'}</dd>
              </div>
              <div>
                <dt>Student ID</dt>
                <dd>{invoice.studentId || '—'}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{invoice.studentEmail || '—'}</dd>
              </div>
              <div>
                <dt>Program</dt>
                <dd>{invoice.programName || invoice.programId || '—'}</dd>
              </div>
              <div>
                <dt>Academic year</dt>
                <dd>{invoice.academicYearName || (invoice.academicYearId ? invoice.academicYearId : 'Short Course')}</dd>
              </div>
              <div>
                <dt>Semester</dt>
                <dd>{invoice.semesterName || (invoice.semesterId ? invoice.semesterId : '—')}</dd>
              </div>
            </dl>
          </section>
        </div>
        <section className="admin-panel" style={{ marginTop: 18 }}>
          <div className="eyebrow">Financial summary</div>
          <h2>Financial Summary</h2>
          <dl className="profile-detail-list">
            {invoice.discount ? (
              <>
                <div>
                  <dt>Fee before discount</dt>
                  <dd>{formatMoney(invoice.subtotal ?? invoiceAmount(invoice), invoice.currency)}</dd>
                </div>
                <div>
                  <dt>Scholarship / discount</dt>
                  <dd>−{formatMoney(invoice.discount, invoice.currency)}</dd>
                </div>
              </>
            ) : null}
            <div>
              <dt>Amount due</dt>
              <dd>{formatMoney(invoiceAmount(invoice), invoice.currency)}</dd>
            </div>
            <div>
              <dt>Amount paid</dt>
              <dd>{formatMoney(invoice.amountPaid, invoice.currency)}</dd>
            </div>
            <div>
              <dt>Balance</dt>
              <dd>{formatMoney(invoice.balance, invoice.currency)}</dd>
            </div>
            <div>
              <dt>Currency</dt>
              <dd>{invoice.currency}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <StatusBadge status={invoice.status} />
              </dd>
            </div>
          </dl>
          <p className="modal-muted" style={{ marginTop: 12 }}>
            Balance is calculated in the database (amount − amount paid). Payments are applied only
            through settlement — not from this screen.
          </p>
        </section>
        <section className="admin-panel" style={{ marginTop: 18 }}>
          <div className="eyebrow">Payments</div>
          <h2>Payment History</h2>
          {paymentsError ? <Notice tone="error">{paymentsError}</Notice> : null}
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
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      {paymentsError
                        ? 'Payment rows cannot be loaded yet.'
                        : 'No payments recorded for this invoice.'}
                    </td>
                  </tr>
                ) : (
                  payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{payment.completedAt || payment.createdAt}</td>
                      <td>{formatMoney(payment.amount, payment.currency)}</td>
                      <td>{payment.method}</td>
                      <td>{payment.reference}</td>
                      <td>
                        <StatusBadge status={payment.status} variant="result-status" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </section>

      {editOpen ? (
        <InvoiceFormModal
          invoice={invoice}
          options={options}
          onClose={() => setEditOpen(false)}
          onSaved={(result) => {
            setEditOpen(false)
            setNotice({ tone: 'success', text: result.message })
          }}
        />
      ) : null}

      {statusAction ? (
        <Modal
          className="admin-course-form"
          onClose={pending ? () => undefined : () => setStatusAction(null)}
          showClose={!pending}
          labelledBy="invoice-detail-status-title"
        >
          <div className="eyebrow orange-text">Confirm status change</div>
          <h2 id="invoice-detail-status-title">{statusAction.title}</h2>
          <p>{statusAction.body}</p>
          <div className="modal-actions">
            <button
              type="button"
              className="outline-button"
              disabled={pending}
              onClick={() => setStatusAction(null)}
            >
              Back
            </button>
            <button type="button" className="button" disabled={pending} onClick={handleStatusConfirm}>
              {pending ? 'Updating…' : 'Confirm'}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}
