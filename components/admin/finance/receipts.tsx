'use client'

import { useState } from 'react'

import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import { ReceiptDetailModal } from '@/components/student/finance/payment-modals'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { SearchInput } from '@/components/shared/search-input'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getInvoice } from '@/data/invoices'
import { receipts as seedReceipts } from '@/data/receipts'
import { resolveStudentName } from '@/data/resolve'
import { formatMoney } from '@/lib/format'
import type { Receipt } from '@/types'

export function AdminReceipts() {
  const [query, setQuery] = useState('')
  const [viewReceipt, setViewReceipt] = useState<Receipt | null>(null)
  const [notice, setNotice] = useState('')
  const rows = seedReceipts
  const filtered = rows.filter((item) =>
    `${item.id} ${item.invoiceId} ${resolveStudentName(item.studentId)}`.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <>
      <section className="dashboard-content finance-admin-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Receipts"
          description="View and print student payment receipts."
        />
        <FinanceSubNav />
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="student-admin-stats"
          items={[
            { label: 'Total Receipts', value: String(rows.length) },
            { label: 'Total Amount', value: formatMoney(rows.reduce((sum, item) => sum + item.amount, 0)) },
            { label: 'Students', value: String(new Set(rows.map((item) => item.studentId)).size) },
            { label: 'Status', value: 'Paid' },
          ]}
        />
        <div className="admin-student-filters">
          <SearchInput value={query} onChange={setQuery} placeholder="Search receipt, student, or invoice" label="Search receipts" />
        </div>
        <div className="managed-student-table-wrap">
          <table className="managed-student-table finance-table">
            <thead>
              <tr>
                <th>Receipt Number</th>
                <th>Student</th>
                <th>Invoice</th>
                <th>Amount</th>
                <th>Payment Method</th>
                <th>Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((receipt) => (
                <tr key={receipt.id}>
                  <td>
                    <strong>{receipt.id}</strong>
                  </td>
                  <td>
                    <strong>{resolveStudentName(receipt.studentId)}</strong>
                    <div className="enrollment-id">{receipt.studentId}</div>
                  </td>
                  <td>{receipt.invoiceId}</td>
                  <td>{formatMoney(receipt.amount)}</td>
                  <td>{receipt.method}</td>
                  <td>{receipt.date}</td>
                  <td>
                    <StatusBadge status={receipt.status} />
                  </td>
                  <td>
                    <button type="button" className="text-link" onClick={() => setViewReceipt(receipt)}>
                      View
                    </button>
                    <button type="button" className="text-link" onClick={() => setNotice('Print is UI-only in this prototype.')}>
                      Print
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {viewReceipt && (
        <ReceiptDetailModal
          receipt={viewReceipt}
          invoice={getInvoice(viewReceipt.invoiceId)}
          onClose={() => setViewReceipt(null)}
        />
      )}
    </>
  )
}
