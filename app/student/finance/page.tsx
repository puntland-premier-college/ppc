import type { Metadata } from 'next'

import { StatementInvoices, StatementPayments, StatementTotals, discountLabel } from '@/components/finance/statement-view'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { getPortalSession } from '@/lib/auth/access'
import { getStudentStatement } from '@/lib/finance/statement'
import { visibleChannels } from '@/lib/settings/schema'
import { getPaymentSettings } from '@/lib/settings/settings'

export const metadata: Metadata = { title: 'Finance' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  // The student layout already requires a student session; this only reads the id.
  const session = await getPortalSession()
  const [result, payments] = await Promise.all([
    session ? getStudentStatement(session.userId) : Promise.resolve(null),
    getPaymentSettings(),
  ])
  const channels = visibleChannels(payments)

  return (
    <section className="dashboard-content student-finance-page">
      <PageHeader
        className="assignments-header"
        eyebrow="My finance"
        title="Fees & Payments"
        description="Your invoices, payments and receipts. Payments are recorded by the finance office."
      />

      {!result || !result.ok ? (
        <Notice tone="error">{result?.message ?? 'Finance records could not be loaded.'}</Notice>
      ) : (
        <>
          <StatementTotals statement={result.statement} />

          {result.statement.discounts.some((d) => d.status === 'active') ? (
            <div className="finance-scholarship-note">
              <strong>Scholarship / discount:</strong>{' '}
              {result.statement.discounts
                .filter((d) => d.status === 'active')
                .map((d) => `${discountLabel(d)} (${d.reason})`)
                .join(' · ')}
            </div>
          ) : null}

          <div className="finance-columns">
            <section className="finance-card">
              <h2>Invoices</h2>
              <StatementInvoices statement={result.statement} />
            </section>

            <aside className="finance-card finance-how-to-pay">
              <h2>How to pay</h2>
              {channels.length ? (
                <ul className="finance-channels">
                  {channels.map((c) => (
                    <li key={c.method}>
                      <strong>{c.label}</strong>
                      <span>{c.account}</span>
                      {c.detail ? <small>{c.detail}</small> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="finance-empty">Contact the finance office for payment details.</p>
              )}
              <ol className="finance-steps">
                {payments.instructions.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </aside>
          </div>

          <section className="finance-card">
            <h2>Payments &amp; receipts</h2>
            <StatementPayments
              statement={result.statement}
              receiptHref={(id) => `/student/finance/receipts/${encodeURIComponent(id)}`}
            />
          </section>
        </>
      )}
    </section>
  )
}
