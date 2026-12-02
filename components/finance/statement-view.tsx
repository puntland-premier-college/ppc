import Link from 'next/link'
import type { ReactNode } from 'react'

import { StatusBadge } from '@/components/shared/status-badge'
import { FEE_TYPE_OPTIONS } from '@/lib/admin/fee-shared'
import { PAYMENT_METHOD_OPTIONS } from '@/lib/admin/payment-shared'
import type { StudentStatement } from '@/lib/finance/statement'
import { formatCalendarDate, formatInstantInEat } from '@/lib/timezone/somalia'

export const usd = (value: number) =>
  `USD ${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const STATUS_LABEL: Record<string, string> = {
  unpaid: 'Unpaid',
  partially_paid: 'Partially paid',
  paid: 'Paid',
  overdue: 'Overdue',
  cancelled: 'Cancelled',
  draft: 'Draft',
  successful: 'Successful',
  voided: 'Voided',
  pending: 'Pending',
  failed: 'Failed',
}

export const feeTypeLabel = (code: string) => FEE_TYPE_OPTIONS.find((t) => t.value === code)?.label ?? 'Other'
export const methodLabel = (code: string) => PAYMENT_METHOD_OPTIONS.find((m) => m.value === code)?.label ?? code
export const statusLabel = (code: string) => STATUS_LABEL[code] ?? code

/** Totals strip: billed, paid, balance, overdue. */
export function StatementTotals({ statement }: { statement: StudentStatement }) {
  const t = statement.totals
  return (
    <div className="finance-totals">
      <div>
        <span>Total billed</span>
        <strong>{usd(t.billed)}</strong>
        {t.discounts > 0 ? <small>after {usd(t.discounts)} scholarship / discount</small> : <small>All invoices</small>}
      </div>
      <div>
        <span>Paid</span>
        <strong>{usd(t.paid)}</strong>
        <small>{statement.payments.filter((p) => p.status === 'successful').length} payment(s)</small>
      </div>
      <div className={t.balance > 0 ? 'is-due' : 'is-clear'}>
        <span>Balance due</span>
        <strong>{usd(t.balance)}</strong>
        <small>{t.openInvoices ? `${t.openInvoices} open invoice(s)` : 'Nothing outstanding'}</small>
      </div>
      <div className={t.overdue > 0 ? 'is-overdue' : undefined}>
        <span>Overdue</span>
        <strong>{usd(t.overdue)}</strong>
        <small>{t.overdue > 0 ? 'Past the due date' : 'None overdue'}</small>
      </div>
    </div>
  )
}

export function StatementInvoices({
  statement,
  invoiceHref,
  action,
}: {
  statement: StudentStatement
  invoiceHref?: (id: string) => string
  /** Optional per-invoice action (e.g. "Record payment" for admins). */
  action?: (invoiceId: string, balance: number) => ReactNode
}) {
  if (statement.invoices.length === 0) {
    return <p className="finance-empty">No invoices yet.</p>
  }
  return (
    <div className="managed-student-table-wrap">
      <table className="managed-student-table finance-statement-table">
        <thead>
          <tr>
            <th>Invoice</th>
            <th>For</th>
            <th className="num">Amount</th>
            <th className="num">Paid</th>
            <th className="num">Balance</th>
            <th>Due</th>
            <th>Status</th>
            {action ? <th aria-label="Actions" /> : null}
          </tr>
        </thead>
        <tbody>
          {statement.invoices.map((inv) => (
            <tr key={inv.id} className={inv.status === 'overdue' ? 'is-overdue' : undefined}>
              <td>
                {invoiceHref ? (
                  <Link className="text-link" href={invoiceHref(inv.id)}>
                    <strong>{inv.number}</strong>
                  </Link>
                ) : (
                  <strong>{inv.number}</strong>
                )}
              </td>
              <td>
                <strong>{inv.description}</strong>
                <small className="finance-sub">
                  {[feeTypeLabel(inv.feeType), inv.period].filter(Boolean).join(' · ')}
                </small>
              </td>
              <td className="num">
                {inv.discount > 0 ? (
                  <>
                    <s className="finance-gross">{usd(inv.gross)}</s>
                    <span className="finance-discount">−{usd(inv.discount)}</span>
                  </>
                ) : null}
                <strong>{usd(inv.amount)}</strong>
              </td>
              <td className="num">{usd(inv.paid)}</td>
              <td className="num">
                <strong>{usd(inv.balance)}</strong>
              </td>
              <td>{inv.dueDate ? formatCalendarDate(inv.dueDate) : '—'}</td>
              <td>
                <StatusBadge status={statusLabel(inv.status)} variant="result-status" />
              </td>
              {action ? <td>{inv.balance > 0 && inv.status !== 'cancelled' ? action(inv.id, inv.balance) : null}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function StatementPayments({
  statement,
  receiptHref,
  paymentHref,
}: {
  statement: StudentStatement
  receiptHref: (id: string) => string
  paymentHref?: (id: string) => string
}) {
  if (statement.payments.length === 0) {
    return <p className="finance-empty">No payments recorded yet.</p>
  }
  return (
    <div className="managed-student-table-wrap">
      <table className="managed-student-table finance-statement-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Reference</th>
            <th>Invoice</th>
            <th>Method</th>
            <th className="num">Amount</th>
            <th>Status</th>
            <th>Receipt</th>
          </tr>
        </thead>
        <tbody>
          {statement.payments.map((p) => (
            <tr key={p.id} className={p.status === 'voided' ? 'is-voided' : undefined}>
              <td>{formatInstantInEat(p.recordedAt)}</td>
              <td>
                {paymentHref ? (
                  <Link className="text-link" href={paymentHref(p.id)}>
                    {p.reference}
                  </Link>
                ) : (
                  p.reference
                )}
                {p.voidReason ? <small className="finance-sub">Voided: {p.voidReason}</small> : null}
              </td>
              <td>{p.invoiceNumber || '—'}</td>
              <td>{methodLabel(p.method)}</td>
              <td className="num">{usd(p.amount)}</td>
              <td>
                <StatusBadge status={statusLabel(p.status)} variant="result-status" />
              </td>
              <td>
                {p.receiptId ? (
                  <Link className="text-link" href={receiptHref(p.receiptId)}>
                    {p.receiptNumber}
                  </Link>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function discountLabel(d: { kind: 'percent' | 'fixed'; value: number; feeType: string | null }) {
  const amount = d.kind === 'percent' ? `${d.value}%` : usd(d.value)
  return `${amount} off ${d.feeType ? feeTypeLabel(d.feeType).toLowerCase() + ' fees' : 'all fees'}`
}
