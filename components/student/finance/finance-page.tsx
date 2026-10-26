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
    setNotice(
      `Demo payment ${payment.reference} recorded in this browser session only. Waafi is not connected — no real charge was made.`,
    )
    setTab('Payment History')
  }

  return (
    <>
      <section className="dashboard-content finance-page">
        <PageHeader
          className="page-title-row results-title"
          eyebrow="Fees & payments"
          title="Finance"
          description="Review fees, balances, payments, and receipts from local sample finance data."
        >
          <span className="prototype-note">Mock payments · Waafi not connected</span>
        </PageHeader>
        {notice && <Notice>{notice}</Notice>}
        <StatGrid
          className="result-summary finance-summary"
          items={[
            { label: 'Total fees', value: formatMoney(summary.totalFees), hint: 'All sample invoices' },
            { label: 'Amount paid', value: formatMoney(summary.amountPaid), hint: 'Sum of invoice amountPaid' },
            {
              label: 'Outstanding balance',
              value: formatMoney(summary.outstanding),
              hint: 'Sum of invoice balances',
            },
            { label: 'Next due', value: summary.nextDue, hint: 'Earliest unpaid due date' },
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
            <div className="enrollment-summary finance-balance-grid">
              <div>
                <strong>{formatMoney(outstandingInvoice.total)}</strong>
                <span>Total</span>
              </div>
              <div>
                <strong>{formatMoney(outstandingInvoice.amountPaid)}</strong>
                <span>Paid</span>
              </div>
              <div>
                <strong className="finance-balance-emphasis">{formatMoney(outstandingInvoice.balance)}</strong>
                <span>Remaining</span>
              </div>
              <div>
                <strong>{outstandingInvoice.dueDate}</strong>
                <span>Due</span>
              </div>
            </div>
            <p className="panel-muted student-sample-note">
              Pay Now runs a local demo only. It does not confirm a real Waafi transaction or update the database.
            </p>
            <div className="finance-outstanding-actions">
              <button
                type="button"
                className="button"
                onClick={() => {
                  setForceFail(false)
                  setPayInvoice(outstandingInvoice)
                }}
              >
                Pay Now (demo)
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
            <>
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
                        <td className="finance-amount">{formatMoney(invoice.total)}</td>
                        <td className="finance-amount">{formatMoney(invoice.amountPaid)}</td>
                        <td className="finance-amount finance-balance-cell">{formatMoney(invoice.balance)}</td>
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
                              Pay (demo)
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="student-finance-cards" aria-label="Student invoices">
                {invoiceRows.map((invoice) => (
                  <article className="student-finance-card" key={`card-${invoice.id}`}>
                    <div className="student-finance-card-top">
                      <div>
                        <strong>{invoice.id}</strong>
                        <p>{invoice.description}</p>
                      </div>
                      <StatusBadge status={invoice.status} />
                    </div>
                    <div className="student-finance-card-grid">
                      <div>
                        <span>Program</span>
                        <strong>{resolveProgramName(invoice.programId)}</strong>
                      </div>
                      <div>
                        <span>Due</span>
                        <strong>{invoice.dueDate}</strong>
                      </div>
                      <div>
                        <span>Total</span>
                        <strong>{formatMoney(invoice.total)}</strong>
                      </div>
                      <div>
                        <span>Paid</span>
                        <strong>{formatMoney(invoice.amountPaid)}</strong>
                      </div>
                      <div>
                        <span>Balance</span>
                        <strong className="finance-balance-emphasis">{formatMoney(invoice.balance)}</strong>
                      </div>
                    </div>
                    <div className="student-finance-card-actions">
                      <button type="button" className="outline-button" onClick={() => setViewInvoice(invoice)}>
                        View
                      </button>
                      {invoice.balance > 0 ? (
                        <button
                          type="button"
                          className="button button-small"
                          onClick={() => {
                            setForceFail(false)
                            setPayInvoice(invoice)
                          }}
                        >
                          Pay (demo)
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {tab === 'Payment History' && (
            <>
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
                          <td className="finance-amount">{formatMoney(payment.amount)}</td>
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
              <div className="student-finance-cards" aria-label="Payment history">
                {paymentRows.map((payment) => {
                  const receipt = receiptRows.find((item) => item.paymentId === payment.id)
                  return (
                    <article className="student-finance-card" key={`card-${payment.id}`}>
                      <div className="student-finance-card-top">
                        <div>
                          <strong>{payment.reference}</strong>
                          <p>
                            {payment.invoiceId} · {payment.completedAt || payment.createdAt}
                          </p>
                        </div>
                        <StatusBadge status={payment.status} variant="result-status" />
                      </div>
                      <div className="student-finance-card-grid">
                        <div>
                          <span>Amount</span>
                          <strong>{formatMoney(payment.amount)}</strong>
                        </div>
                        <div>
                          <span>Method</span>
                          <strong>{payment.method}</strong>
                        </div>
                      </div>
                      {receipt ? (
                        <div className="student-finance-card-actions">
                          <button type="button" className="outline-button" onClick={() => setViewReceipt(receipt)}>
                            View Receipt
                          </button>
                        </div>
                      ) : null}
                    </article>
                  )
                })}
              </div>
            </>
          )}

          {tab === 'Receipts' && (
            <>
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
                        <td className="finance-amount">{formatMoney(receipt.amount)}</td>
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
              <div className="student-finance-cards" aria-label="Receipts">
                {receiptRows.map((receipt) => (
                  <article className="student-finance-card" key={`card-${receipt.id}`}>
                    <div className="student-finance-card-top">
                      <div>
                        <strong>{receipt.id}</strong>
                        <p>
                          {receipt.invoiceId} · {receipt.date}
                        </p>
                      </div>
                      <StatusBadge status={receipt.status} />
                    </div>
                    <div className="student-finance-card-grid">
                      <div>
                        <span>Amount</span>
                        <strong>{formatMoney(receipt.amount)}</strong>
                      </div>
                      <div>
                        <span>Method</span>
                        <strong>{receipt.method}</strong>
                      </div>
                    </div>
                    <div className="student-finance-card-actions">
                      <button type="button" className="outline-button" onClick={() => setViewReceipt(receipt)}>
                        View
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </section>

      {viewInvoice && (
        <InvoiceDetailModal
          invoice={viewInvoice}
          payments={getPaymentsForInvoice(viewInvoice.id).concat(
            paymentRows.filter(
              (item) =>
                item.invoiceId === viewInvoice.id &&
                !getPaymentsForInvoice(viewInvoice.id).some((p) => p.id === item.id),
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
