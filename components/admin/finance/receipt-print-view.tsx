'use client'

import {
  ADMIN_CONFIRMED_LABEL,
  isAdminConfirmedPaymentReference,
} from '@/lib/admin/payment-shared'
import { formatMoney } from '@/lib/format'
import { DEFAULT_COLLEGE, type CollegeSettings } from '@/lib/settings/schema'
import type { Receipt } from '@/types'

/** Printable receipt body — used in detail modal / print window. */
export function ReceiptPrintView({
  receipt,
  college = DEFAULT_COLLEGE,
}: {
  receipt: Receipt
  college?: CollegeSettings
}) {
  const contact = [
    [college.address, college.city, college.country].filter(Boolean).join(', '),
    college.phone,
    college.email,
  ].filter(Boolean)
  const number = receipt.receiptNumber || receipt.id
  const paymentRef = receipt.paymentReference || receipt.transactionReference || '—'
  const adminConfirmed =
    receipt.adminConfirmed === true ||
    isAdminConfirmedPaymentReference(paymentRef)

  return (
    <div className="receipt-print-sheet" id="receipt-print-root">
      <div className="eyebrow orange-text">{college.name}</div>
      {contact.length ? <p className="receipt-college-contact">{contact.join(' · ')}</p> : null}
      <h1 className="receipt-print-title">Payment Receipt</h1>
      {receipt.voided ? (
        <p className="receipt-voided-stamp" role="status">
          VOIDED — this payment was reversed{receipt.voidReason ? `: ${receipt.voidReason}` : ''}. This receipt is no
          longer valid.
        </p>
      ) : null}
      <p className="modal-muted receipt-print-subtitle">{number}</p>

      <dl className="profile-detail-list">
        <div>
          <dt>Receipt number</dt>
          <dd>{number}</dd>
        </div>
        <div>
          <dt>Student</dt>
          <dd>
            {receipt.studentName || '—'} ({receipt.studentId})
          </dd>
        </div>
        <div>
          <dt>Invoice</dt>
          <dd>{receipt.invoiceNumber || receipt.invoiceId}</dd>
        </div>
        <div>
          <dt>Payment reference</dt>
          <dd>{paymentRef}</dd>
        </div>
        <div>
          <dt>Payment method</dt>
          <dd>{receipt.method}</dd>
        </div>
        <div>
          <dt>Amount</dt>
          <dd>{formatMoney(receipt.amount, receipt.currency)}</dd>
        </div>
        <div>
          <dt>Issue date</dt>
          <dd>{receipt.date}</dd>
        </div>
        <div>
          <dt>Confirmation</dt>
          <dd>
            {adminConfirmed ? (
              <>
                {ADMIN_CONFIRMED_LABEL}
                <div className="enrollment-id" style={{ marginTop: 6 }}>
                  An administrator recorded the related payment after verifying
                  funds offline. This receipt does not mean a Sahal, Zaad, EVC
                  Plus, or Waafi API confirmed the payment.
                </div>
              </>
            ) : (
              <span className="enrollment-id">
                Not identified as an auto-generated admin manual payment
                (ADMIN-PAY-*). Provider confirmation is not asserted from this
                receipt alone.
              </span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  )
}

export function printReceiptElement() {
  if (typeof window === 'undefined') return
  window.print()
}
