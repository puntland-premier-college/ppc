'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import {
  printReceiptElement,
  ReceiptPrintView,
} from '@/components/admin/finance/receipt-print-view'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import type { CollegeSettings } from '@/lib/settings/schema'
import {
  ADMIN_CONFIRMED_LABEL,
  isAdminConfirmedPaymentReference,
} from '@/lib/admin/payment-shared'
import { formatMoney } from '@/lib/format'
import type { Receipt } from '@/types'

export function AdminReceipts({
  receipts,
  loadError,
  college,
}: {
  receipts: Receipt[]
  loadError?: string | null
  college?: CollegeSettings
}) {
  const [query, setQuery] = useState('')
  const [method, setMethod] = useState('All')
  const [viewReceipt, setViewReceipt] = useState<Receipt | null>(null)

  const filtered = useMemo(
    () =>
      receipts.filter((item) => {
        if (method !== 'All' && item.method !== method) return false
        const number = item.receiptNumber || item.id
        const haystack =
          `${number} ${item.studentId} ${item.studentName || ''} ${item.invoiceNumber || item.invoiceId} ${item.paymentReference || item.transactionReference || ''}`.toLowerCase()
        return haystack.includes(query.toLowerCase())
      }),
    [receipts, query, method],
  )

  const stats = useMemo(() => {
    const totalAmount = receipts.reduce((sum, item) => sum + item.amount, 0)
    const students = new Set(receipts.map((item) => item.studentId)).size
    const adminConfirmed = receipts.filter(
      (item) =>
        item.adminConfirmed ||
        isAdminConfirmedPaymentReference(
          item.paymentReference || item.transactionReference,
        ),
    ).length
    return [
      { label: 'Total Receipts', value: String(receipts.length) },
      { label: 'Total Amount', value: formatMoney(totalAmount) },
      { label: 'Students', value: String(students) },
      { label: 'Admin-confirmed', value: String(adminConfirmed) },
    ]
  }, [receipts])

  return (
    <>
      <section className="dashboard-content finance-admin-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Receipts"
          description="Official receipts from Supabase (issued when payments settle). One receipt per settled payment."
        />
        <FinanceSubNav />
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        <StatGrid className="student-admin-stats" items={stats} />
        <div className="admin-student-filters enrollment-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search receipt, student, invoice, or payment reference"
            label="Search receipts"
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
          <button
            type="button"
            className="outline-button"
            onClick={() => {
              setQuery('')
              setMethod('All')
            }}
          >
            Clear Filters
          </button>
        </div>
        <div className="managed-student-table-wrap">
          <table className="managed-student-table finance-table">
            <thead>
              <tr>
                <th>Receipt Number</th>
                <th>Student</th>
                <th>Invoice</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Payment reference</th>
                <th>Confirmation</th>
                <th>Issued</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    {loadError
                      ? 'Live receipts could not be loaded. Mock/demo receipts are not shown.'
                      : receipts.length === 0
                        ? 'No receipts in Supabase yet. Receipts are issued automatically when a payment settles — this is not demo data.'
                        : 'No receipts match the current filters.'}
                  </td>
                </tr>
              ) : (
                filtered.map((receipt) => {
                  const number = receipt.receiptNumber || receipt.id
                  const paymentRef =
                    receipt.paymentReference || receipt.transactionReference || '—'
                  const adminConfirmed =
                    receipt.adminConfirmed === true ||
                    isAdminConfirmedPaymentReference(paymentRef)
                  return (
                    <tr key={receipt.id}>
                      <td>
                        <strong>{number}</strong>
                      </td>
                      <td>
                        <strong>{receipt.studentName || '—'}</strong>
                        <div className="enrollment-id">{receipt.studentId}</div>
                      </td>
                      <td>
                        {receipt.invoiceId ? (
                          <Link
                            className="text-link"
                            href={`/admin/finance/invoices/${receipt.invoiceId}`}
                          >
                            {receipt.invoiceNumber || receipt.invoiceId.slice(0, 8)}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{formatMoney(receipt.amount, receipt.currency)}</td>
                      <td>{receipt.method}</td>
                      <td>{paymentRef}</td>
                      <td>
                        {receipt.voided ? (
                          <StatusBadge status="Voided" variant="result-status" />
                        ) : adminConfirmed ? (
                          <StatusBadge
                            status={ADMIN_CONFIRMED_LABEL}
                            variant="result-status"
                          />
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{receipt.date}</td>
                      <td>
                        <Link
                          className="text-link"
                          href={`/admin/finance/receipts/${receipt.id}`}
                        >
                          View
                        </Link>
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => setViewReceipt(receipt)}
                        >
                          Print
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {viewReceipt ? (
        <Modal
          className="finance-detail-modal receipt-print-modal"
          onClose={() => setViewReceipt(null)}
          showClose
          labelledBy="receipt-print-title"
        >
          <h2 id="receipt-print-title" className="sr-only">
            Print receipt
          </h2>
          <ReceiptPrintView receipt={viewReceipt} college={college} />
          <div className="modal-actions no-print">
            <button
              type="button"
              className="outline-button"
              onClick={() => setViewReceipt(null)}
            >
              Close
            </button>
            <button type="button" className="button" onClick={printReceiptElement}>
              Print Receipt
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  )
}

export function AdminReceiptDetails({
  receipt,
  loadError,
  college,
}: {
  receipt: Receipt
  loadError?: string | null
  college?: CollegeSettings
}) {
  const number = receipt.receiptNumber || receipt.id
  const paymentRef =
    receipt.paymentReference || receipt.transactionReference || '—'
  const adminConfirmed =
    receipt.adminConfirmed === true ||
    isAdminConfirmedPaymentReference(paymentRef)

  return (
    <section className="dashboard-content finance-admin-page">
      <Link className="back-course-link no-print" href="/admin/finance/receipts">
        ← Back to Receipts
      </Link>
      <header className="admin-student-detail-header no-print">
        <div>
          <div className="eyebrow orange-text">Receipt profile</div>
          <h1>{number}</h1>
          <p>
            {receipt.studentName || receipt.studentId} ·{" "}
            {receipt.invoiceNumber || receipt.invoiceId} ·{" "}
            {formatMoney(receipt.amount, receipt.currency)}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            <StatusBadge status={receipt.voided ? 'Voided' : 'Paid'} variant="result-status" />
            {adminConfirmed ? (
              <StatusBadge status={ADMIN_CONFIRMED_LABEL} variant="result-status" />
            ) : null}
          </div>
          <div className="modal-actions" style={{ marginTop: 12 }}>
            <button type="button" className="button" onClick={printReceiptElement}>
              Print Receipt
            </button>
          </div>
        </div>
      </header>
      <FinanceSubNav />
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      <div className="exam-detail-grid">
        <section className="admin-panel">
          <ReceiptPrintView receipt={receipt} college={college} />
          <p className="modal-muted no-print" style={{ marginTop: 14 }}>
            Receipts are issued only for settled successful payments. Amount matches
            the payment (including partial payments). Browser print is supported;
            PDF download is not implemented.
          </p>
        </section>
      </div>
    </section>
  )
}
