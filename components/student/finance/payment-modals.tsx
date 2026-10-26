'use client'

import { useMemo, useState } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatusBadge } from '@/components/shared/status-badge'
import { resolveProgramName, resolveSemesterName, resolveYearName } from '@/data/resolve'
import { getStudentName } from '@/data/students'
import { formatMoney } from '@/lib/format'
import type { Invoice, Payment, PaymentMethod, Receipt } from '@/types'

type Step = 'amount' | 'method' | 'confirm' | 'processing' | 'success' | 'failed'

const METHODS: PaymentMethod[] = ['Sahal', 'Zaad', 'EVC Plus']

interface PaymentFlowModalProps {
  invoice: Invoice
  onClose: () => void
  onSuccess: (payment: Payment, receipt: Receipt, updatedInvoice: Invoice) => void
  /** When true, the mock payment ends in the failed state. */
  forceFail?: boolean
}

export function PaymentFlowModal({ invoice, onClose, onSuccess, forceFail = false }: PaymentFlowModalProps) {
  const [step, setStep] = useState<Step>('amount')
  const [amount, setAmount] = useState(String(invoice.balance.toFixed(2)))
  const [method, setMethod] = useState<PaymentMethod>('EVC Plus')
  const [error, setError] = useState('')
  const [created, setCreated] = useState<{ payment: Payment; receipt: Receipt; invoice: Invoice } | null>(null)

  const parsedAmount = Number(amount)
  const remainingAfter = useMemo(() => Math.max(0, invoice.balance - (Number.isFinite(parsedAmount) ? parsedAmount : 0)), [invoice.balance, parsedAmount])

  const validateAmount = () => {
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid payment amount.')
      return false
    }
    if (parsedAmount > invoice.balance) {
      setError('Amount cannot exceed the outstanding balance.')
      return false
    }
    setError('')
    return true
  }

  const runMockPayment = () => {
    setStep('processing')
    window.setTimeout(() => {
      if (forceFail) {
        setStep('failed')
        return
      }
      const stamp = Date.now().toString().slice(-4)
      const paymentId = `PAY-2026-${stamp}`
      const reference = `DEMO-PAY-${stamp}`
      const txn = `DEMO-TXN-${stamp}`
      const payment: Payment = {
        id: paymentId,
        invoiceId: invoice.id,
        studentId: invoice.studentId,
        amount: parsedAmount,
        currency: invoice.currency,
        method,
        provider: 'Waafi',
        reference,
        providerTransactionId: txn,
        merchantReference: `DEMO-MRC-${stamp}`,
        status: 'Successful',
        createdAt: '02 Oct 2026',
        completedAt: '02 Oct 2026',
      }
      const receipt: Receipt = {
        id: `REC-2026-${stamp}`,
        paymentId,
        invoiceId: invoice.id,
        studentId: invoice.studentId,
        amount: parsedAmount,
        currency: invoice.currency,
        method,
        transactionReference: txn,
        date: '02 Oct 2026',
        status: 'Paid',
      }
      const amountPaid = invoice.amountPaid + parsedAmount
      const balance = Math.max(0, invoice.total - amountPaid)
      const updatedInvoice: Invoice = {
        ...invoice,
        amountPaid,
        balance,
        status: balance === 0 ? 'Paid' : 'Partially Paid',
      }
      setCreated({ payment, receipt, invoice: updatedInvoice })
      setStep('success')
      onSuccess(payment, receipt, updatedInvoice)
    }, 900)
  }

  return (
    <Modal className="finance-payment-modal" onClose={onClose} showClose labelledBy="payment-flow-title">
      <div className="eyebrow orange-text">Mock payment · Demo only</div>
      <h2 id="payment-flow-title">Pay Now</h2>
      <p className="modal-muted">
        {invoice.id} · {invoice.description} · Balance {formatMoney(invoice.balance)}
      </p>

      {step === 'amount' && (
        <>
          <div className="selection-summary">
            <strong>Outstanding balance</strong>
            <span>{formatMoney(invoice.balance)}</span>
          </div>
          <div className="course-form-grid">
            <label className="full-field">
              Amount to Pay (USD)
              <input
                type="number"
                min={0.01}
                max={invoice.balance}
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
          </div>
          {error && <p className="field-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                if (validateAmount()) setStep('method')
              }}
            >
              Continue
            </button>
          </div>
        </>
      )}

      {step === 'method' && (
        <>
          <div className="form-section-label">Choose Payment Method</div>
          <div className="finance-method-grid">
            {METHODS.map((item) => (
              <button
                key={item}
                type="button"
                className={`finance-method-card ${method === item ? 'active' : ''}`}
                onClick={() => setMethod(item)}
              >
                <strong>{item}</strong>
                <span>via Waafi (future)</span>
              </button>
            ))}
          </div>
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={() => setStep('amount')}>
              Back
            </button>
            <button type="button" className="button" onClick={() => setStep('confirm')}>
              Continue
            </button>
          </div>
        </>
      )}

      {step === 'confirm' && (
        <>
          <div className="form-section-label">Payment Summary</div>
          <dl className="profile-detail-list">
            <div>
              <dt>Invoice</dt>
              <dd>{invoice.id}</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>{formatMoney(parsedAmount)}</dd>
            </div>
            <div>
              <dt>Payment Method</dt>
              <dd>{method}</dd>
            </div>
            <div>
              <dt>Provider</dt>
              <dd>Waafi (not connected)</dd>
            </div>
            <div>
              <dt>Remaining Balance</dt>
              <dd>{formatMoney(remainingAfter)}</dd>
            </div>
          </dl>
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={() => setStep('method')}>
              Cancel
            </button>
            <button type="button" className="button" onClick={runMockPayment}>
              Confirm Payment
            </button>
          </div>
        </>
      )}

      {step === 'processing' && (
        <div className="finance-payment-state">
          <strong>Processing payment...</strong>
          <p>This is a mock demonstration. No real payment is being processed.</p>
        </div>
      )}

      {step === 'success' && created && (
        <div className="finance-payment-state">
          <StatusBadge status="Successful" variant="result-status" />
          <h3>Demo payment recorded</h3>
          <p>
            {formatMoney(created.payment.amount)} was recorded in this browser session only. Waafi is not
            connected — no real payment was processed or confirmed.
          </p>
          <dl className="profile-detail-list">
            <div>
              <dt>Reference</dt>
              <dd>{created.payment.reference}</dd>
            </div>
            <div>
              <dt>Invoice</dt>
              <dd>{created.invoice.id}</dd>
            </div>
            <div>
              <dt>Remaining Balance</dt>
              <dd>{formatMoney(created.invoice.balance)}</dd>
            </div>
            <div>
              <dt>Student</dt>
              <dd>{getStudentName(invoice.studentId)}</dd>
            </div>
            <div>
              <dt>Program</dt>
              <dd>{resolveProgramName(invoice.programId)}</dd>
            </div>
          </dl>
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={onClose}>
              Back to Finance
            </button>
            <button type="button" className="button" onClick={onClose}>
              View Receipt
            </button>
          </div>
        </div>
      )}

      {step === 'failed' && (
        <div className="finance-payment-state">
          <StatusBadge status="Failed" variant="result-status" />
          <h3>Payment Unsuccessful</h3>
          <p>We couldn&apos;t complete this payment in the demo flow.</p>
          <div className="modal-actions">
            <button type="button" className="outline-button" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="outline-button" onClick={() => setStep('method')}>
              Change Payment Method
            </button>
            <button type="button" className="button" onClick={() => setStep('confirm')}>
              Try Again
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

export function InvoiceDetailModal({
  invoice,
  payments,
  onClose,
  onPay,
}: {
  invoice: Invoice
  payments: Payment[]
  onClose: () => void
  onPay?: () => void
}) {
  return (
    <Modal className="finance-detail-modal" onClose={onClose} showClose labelledBy="invoice-detail-title">
      <div className="eyebrow orange-text">Invoice details</div>
      <h2 id="invoice-detail-title">{invoice.id}</h2>
      <p className="modal-muted">{invoice.description}</p>
      <StatusBadge status={invoice.status} />
      <dl className="profile-detail-list" style={{ marginTop: 16 }}>
        <div>
          <dt>Student</dt>
          <dd>{getStudentName(invoice.studentId)}</dd>
        </div>
        <div>
          <dt>Program</dt>
          <dd>{resolveProgramName(invoice.programId)}</dd>
        </div>
        <div>
          <dt>Academic Year</dt>
          <dd>{resolveYearName(invoice.academicYearId)}</dd>
        </div>
        <div>
          <dt>Semester</dt>
          <dd>{resolveSemesterName(invoice.semesterId)}</dd>
        </div>
        <div>
          <dt>Invoice Date</dt>
          <dd>{invoice.invoiceDate}</dd>
        </div>
        <div>
          <dt>Due Date</dt>
          <dd>{invoice.dueDate}</dd>
        </div>
      </dl>
      <div className="form-section-label">Financial breakdown</div>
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
          <dt>Amount Paid</dt>
          <dd>{formatMoney(invoice.amountPaid)}</dd>
        </div>
        <div>
          <dt>Balance</dt>
          <dd>{formatMoney(invoice.balance)}</dd>
        </div>
      </dl>
      <div className="form-section-label">Payment History</div>
      {payments.length === 0 ? (
        <p className="modal-muted">No payments recorded for this invoice.</p>
      ) : (
        <div className="results-table-wrap">
          <table className="results-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Status</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{payment.completedAt || payment.createdAt}</td>
                  <td>{formatMoney(payment.amount)}</td>
                  <td>{payment.method}</td>
                  <td>
                    <StatusBadge status={payment.status} variant="result-status" />
                  </td>
                  <td>{payment.reference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="modal-actions">
        <button type="button" className="outline-button" onClick={onClose}>
          Close
        </button>
        {invoice.balance > 0 && onPay && (
          <button type="button" className="button" onClick={onPay}>
            Pay Now
          </button>
        )}
      </div>
    </Modal>
  )
}

export function ReceiptDetailModal({
  receipt,
  invoice,
  onClose,
}: {
  receipt: Receipt
  invoice?: Invoice
  onClose: () => void
}) {
  const [notice, setNotice] = useState('')
  return (
    <Modal className="finance-detail-modal" onClose={onClose} showClose labelledBy="receipt-detail-title">
      <div className="eyebrow orange-text">PPC receipt · Demo</div>
      <h2 id="receipt-detail-title">{receipt.id}</h2>
      {notice && <Notice>{notice}</Notice>}
      <dl className="profile-detail-list">
        <div>
          <dt>Student</dt>
          <dd>{getStudentName(receipt.studentId)}</dd>
        </div>
        <div>
          <dt>Student ID</dt>
          <dd>{receipt.studentId}</dd>
        </div>
        <div>
          <dt>Invoice Number</dt>
          <dd>{receipt.invoiceId}</dd>
        </div>
        <div>
          <dt>Program</dt>
          <dd>{invoice ? resolveProgramName(invoice.programId) : '—'}</dd>
        </div>
        <div>
          <dt>Payment Date</dt>
          <dd>{receipt.date}</dd>
        </div>
        <div>
          <dt>Payment Method</dt>
          <dd>{receipt.method}</dd>
        </div>
        <div>
          <dt>Amount</dt>
          <dd>{formatMoney(receipt.amount)}</dd>
        </div>
        <div>
          <dt>Transaction Reference</dt>
          <dd>{receipt.transactionReference}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <StatusBadge status={receipt.status} />
          </dd>
        </div>
      </dl>
      <div className="modal-actions">
        <button type="button" className="outline-button" onClick={onClose}>
          Close
        </button>
        <button type="button" className="button" onClick={() => setNotice('Print is UI-only in this prototype.')}>
          Print Receipt
        </button>
      </div>
    </Modal>
  )
}
