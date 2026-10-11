'use client'

import { useMemo, useState } from 'react'

import {
  InvoiceDetailModal,
  PaymentFlowModal,
  ReceiptDetailModal,
} from '@/components/student/finance/payment-modals'
import { FilterTabs } from '@/components/shared/filter-tabs'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { StatGrid } from '@/components/shared/stat-grid'
import { StatusBadge } from '@/components/shared/status-badge'
import { getInvoicesForStudent } from '@/data/invoices'
import { getPaymentsForInvoice, getPaymentsForStudent } from '@/data/payments'
import { getReceiptsForStudent } from '@/data/receipts'
import { resolveProgramName } from '@/data/resolve'
import { currentStudent } from '@/data/students'
import { formatMoney } from '@/lib/format'
import type { Invoice, Payment, Receipt } from '@/types'

type Tab = 'Invoices' | 'Payment History' | 'Receipts'

export function StudentFinance() {
  const studentId = currentStudent.id
  const [tab, setTab] = useState<Tab>('Invoices')
  const [invoiceRows, setInvoiceRows] = useState(() => getInvoicesForStudent(studentId).map((item) => ({ ...item })))
  const [paymentRows, setPaymentRows] = useState(() => getPaymentsForStudent(studentId).map((item) => ({ ...item })))
  const [receiptRows, setReceiptRows] = useState(() => getReceiptsForStudent(studentId).map((item) => ({ ...item })))
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null)
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null)
  const [forceFail, setForceFail] = useState(false)
  const [viewReceipt, setViewReceipt] = useState<Receipt | null>(null)
  const [notice, setNotice] = useState('')

  const summary = useMemo(() => {
    const totalFees = invoiceRows.reduce((sum, item) => sum + item.total, 0)
    const amountPaid = invoiceRows.reduce((sum, item) => sum + item.amountPaid, 0)
    const outstanding = invoiceRows.reduce((sum, item) => sum + item.balance, 0)
    const nextDue =
      invoiceRows
        .filter((item) => item.balance > 0)
        .map((item) => item.dueDate)
        .sort()[0] ?? '—'
    return { totalFees, amountPaid, outstanding, nextDue }
  }, [invoiceRows])

  const outstandingInvoice =
    invoiceRows.find((item) => item.id === 'INV-2026-001' && item.balance > 0) ||
    invoiceRows.find((item) => item.balance > 0)

  const handlePaymentSuccess = (payment: Payment, receipt: Receipt, updatedInvoice: Invoice) => {
    setInvoiceRows((rows) => rows.map((item) => (item.id === updatedInvoice.id ? updatedInvoice : item)))
    setPaymentRows((rows) => [payment, ...rows])
    setReceiptRows((rows) => [receipt, ...rows])
    setNotice(`Demo payment ${payment.reference} recorded. Waafi is not connected.`)
    setTab('Payment History')
  }

  return (
    <>
      <section className="dashboard-content finance-page">
        <PageHeader
          className="page-title-row results-title"
          eyebrow="Fees & payments"
          title="Finance"
          description="View your fees, payments, outstanding balances, and receipts."
        >
          <span className="prototype-note">Mock payments · Waafi not connected</span>
        </PageHeader>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="result-summary"
          items={[
            { label: 'Total Fees', value: formatMoney(summary.totalFees) },
            { label: 'Amount Paid', value: formatMoney(summary.amountPaid) },
            { label: 'Outstanding Balance', value: formatMoney(summary.outstanding) },
            { label: 'Next Due', value: summary.nextDue },
          ]}
        />

        {outstandingInvoice && (
          <section className="admin-panel finance-outstanding">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Current balance</div>
                <h2>{outstandingInvoice.description}</h2>
              </div>
              <StatusBadge status={outstandingInvoice.status} />
            </div>
            <div className="enrollment-summary">
              <div>
                <strong>{formatMoney(outstandingInvoice.total)}</strong>
                <span>Total</span>
              </div>
              <div>
                <strong>{formatMoney(outstandingInvoice.amountPaid)}</strong>
                <span>Paid</span>
              </div>
              <div>
                <strong>{formatMoney(outstandingInvoice.balance)}</strong>
                <span>Remaining</span>
              </div>
              <div>
                <strong>{outstandingInvoice.dueDate}</strong>
                <span>Due</span>
              </div>
            </div>
            <div className="finance-outstanding-actions">
              <button
                type="button"
                className="button"
                onClick={() => {
                  setForceFail(false)
                  setPayInvoice(outstandingInvoice)
                }}
              >
                Pay Now
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  setForceFail(true)
                  setPayInvoice(outstandingInvoice)
                }}
              >
                Demo Failed Payment
              </button>
            </div>
          </section>
        )}

        <section className="results-panel">
          <div className="results-panel-heading">
            <div>
              <div className="eyebrow">Your records</div>
              <h2>{tab}</h2>
            </div>
          </div>
          <FilterTabs
            className="results-filters"
            label="Finance sections"
            options={['Invoices', 'Payment History', 'Receipts']}
            value={tab}
            onChange={setTab}
          />

          {tab === 'Invoices' && (
            <div className="results-table-wrap">
              <table className="results-table finance-table">
                <caption className="sr-only">Student invoices</caption>
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Description</th>
                    <th>Program</th>
                    <th>Amount</th>
                    <th>Paid</th>
                    <th>Balance</th>
                    <th>Due Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceRows.map((invoice) => (
                    <tr key={invoice.id}>
                      <td>
                        <strong>{invoice.id}</strong>
                      </td>
                      <td>{invoice.description}</td>
                      <td>{resolveProgramName(invoice.programId)}</td>
                      <td>{formatMoney(invoice.total)}</td>
                      <td>{formatMoney(invoice.amountPaid)}</td>
                      <td>{formatMoney(invoice.balance)}</td>
                      <td>{invoice.dueDate}</td>
                      <td>
                        <StatusBadge status={invoice.status} />
                      </td>
                      <td>
                        <button type="button" className="text-link" onClick={() => setViewInvoice(invoice)}>
                          View
                        </button>
                        {invoice.balance > 0 && (
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => {
                              setForceFail(false)
                              setPayInvoice(invoice)
                            }}
                          >
                            Pay
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'Payment History' && (
            <div className="results-table-wrap">
              <table className="results-table finance-table">
                <caption className="sr-only">Payment history</caption>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Reference</th>
                    <th>Invoice</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Status</th>
                    <th>Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentRows.map((payment) => {
                    const receipt = receiptRows.find((item) => item.paymentId === payment.id)
                    return (
                      <tr key={payment.id}>
                        <td>{payment.completedAt || payment.createdAt}</td>
                        <td>{payment.reference}</td>
                        <td>{payment.invoiceId}</td>
                        <td>{formatMoney(payment.amount)}</td>
                        <td>{payment.method}</td>
                        <td>
                          <StatusBadge status={payment.status} variant="result-status" />
                        </td>
                        <td>
                          {receipt ? (
                            <button type="button" className="text-link" onClick={() => setViewReceipt(receipt)}>
                              View Receipt
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'Receipts' && (
            <div className="results-table-wrap">
              <table className="results-table finance-table">
                <caption className="sr-only">Receipts</caption>
                <thead>
                  <tr>
                    <th>Receipt Number</th>
                    <th>Date</th>
                    <th>Invoice</th>
                    <th>Amount</th>
                    <th>Payment Method</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {receiptRows.map((receipt) => (
                    <tr key={receipt.id}>
                      <td>
                        <strong>{receipt.id}</strong>
                      </td>
                      <td>{receipt.date}</td>
                      <td>{receipt.invoiceId}</td>
                      <td>{formatMoney(receipt.amount)}</td>
                      <td>{receipt.method}</td>
                      <td>
                        <StatusBadge status={receipt.status} />
                      </td>
                      <td>
                        <button type="button" className="text-link" onClick={() => setViewReceipt(receipt)}>
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>

      {viewInvoice && (
        <InvoiceDetailModal
          invoice={viewInvoice}
          payments={getPaymentsForInvoice(viewInvoice.id).concat(
            paymentRows.filter(
              (item) => item.invoiceId === viewInvoice.id && !getPaymentsForInvoice(viewInvoice.id).some((p) => p.id === item.id),
            ),
          )}
          onClose={() => setViewInvoice(null)}
          onPay={() => {
            setViewInvoice(null)
            setForceFail(false)
            setPayInvoice(viewInvoice)
          }}
        />
      )}
      {payInvoice && (
        <PaymentFlowModal
          invoice={payInvoice}
          forceFail={forceFail}
          onClose={() => setPayInvoice(null)}
          onSuccess={handlePaymentSuccess}
        />
      )}
      {viewReceipt && (
        <ReceiptDetailModal
          receipt={viewReceipt}
          invoice={invoiceRows.find((item) => item.id === viewReceipt.invoiceId)}
          onClose={() => setViewReceipt(null)}
        />
      )}
    </>
  )
}
