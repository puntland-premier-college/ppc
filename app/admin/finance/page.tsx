import type { Metadata } from 'next'
import Link from 'next/link'

import { FinanceSubNav } from '@/components/admin/finance/finance-subnav'
import { methodLabel, usd } from '@/components/finance/statement-view'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { getFinanceDashboard } from '@/lib/admin/finance-dashboard'
import { formatInstantInEat } from '@/lib/timezone/somalia'

export const metadata: Metadata = { title: 'Finance' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await getFinanceDashboard()

  return (
    <section className="dashboard-content finance-admin-page finance-dashboard">
      <PageHeader
        className="admin-page-header"
        eyebrow="Finance"
        title="Finance Overview"
        description="What has been billed, collected and is still owed. Figures update live from invoices and payments."
      >
        <Link className="button" href="/admin/finance/payments">
          Record payment
        </Link>
      </PageHeader>
      <FinanceSubNav />

      {!result.ok ? (
        <Notice tone="error">{result.message}</Notice>
      ) : (
        (() => {
          const d = result.dashboard
          const monthMax = Math.max(1, ...d.thisMonthByMethod.map((m) => m.amount))
          return (
            <>
              <div className="finance-totals finance-dashboard-totals">
                <div>
                  <span>Total billed</span>
                  <strong>{usd(d.billed)}</strong>
                  <small>{d.discounts > 0 ? `${usd(d.discounts)} given in scholarships` : 'All issued invoices'}</small>
                </div>
                <div className="is-clear">
                  <span>Collected</span>
                  <strong>{usd(d.collected)}</strong>
                  <small>{d.collectionRate === null ? '—' : `${d.collectionRate}% of billed`}</small>
                </div>
                <div className={d.outstanding > 0 ? 'is-due' : undefined}>
                  <span>Outstanding</span>
                  <strong>{usd(d.outstanding)}</strong>
                  <small>{d.openInvoices} open invoice(s)</small>
                </div>
                <div className={d.overdueAmount > 0 ? 'is-overdue' : undefined}>
                  <span>Overdue</span>
                  <strong>{usd(d.overdueAmount)}</strong>
                  <small>{d.overdueCount} invoice(s) past due</small>
                </div>
              </div>

              <div className="finance-columns">
                <section className="finance-card">
                  <h2>Collected in {d.monthLabel}</h2>
                  <p className="finance-big">{usd(d.collectedThisMonth)}</p>
                  {d.thisMonthByMethod.length ? (
                    <ul className="finance-bars">
                      {d.thisMonthByMethod.map((m) => (
                        <li key={m.method}>
                          <span>{methodLabel(m.method)}</span>
                          <span className="finance-bar" aria-hidden="true">
                            <i style={{ width: `${(m.amount / monthMax) * 100}%` }} />
                          </span>
                          <strong>{usd(m.amount)}</strong>
                          <small>{m.count}×</small>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="finance-empty">No payments recorded this month yet.</p>
                  )}
                </section>

                <section className="finance-card">
                  <h2>Recent payments</h2>
                  {d.recentPayments.length ? (
                    <ul className="finance-list">
                      {d.recentPayments.map((p) => (
                        <li key={p.id}>
                          <div>
                            <Link className="text-link" href={`/admin/finance/payments/${p.id}`}>
                              {p.studentName}
                            </Link>
                            <small>
                              {p.reference} · {methodLabel(p.method)} · {formatInstantInEat(p.at)}
                            </small>
                          </div>
                          <strong>{usd(p.amount)}</strong>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="finance-empty">No payments yet.</p>
                  )}
                </section>
              </div>

              <div className="finance-columns">
                <section className="finance-card">
                  <h2>By program</h2>
                  {d.byProgram.length ? (
                    <table className="finance-mini-table">
                      <thead>
                        <tr>
                          <th>Program</th>
                          <th className="num">Billed</th>
                          <th className="num">Collected</th>
                          <th className="num">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.byProgram.map((p) => (
                          <tr key={p.code}>
                            <td>
                              <strong>{p.code}</strong>
                              <small className="finance-sub">{p.name}</small>
                            </td>
                            <td className="num">{usd(p.billed)}</td>
                            <td className="num">{usd(p.collected)}</td>
                            <td className="num">
                              <strong>{usd(p.outstanding)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="finance-empty">No invoices yet.</p>
                  )}
                </section>

                <section className="finance-card">
                  <h2>Largest balances</h2>
                  {d.topDebtors.length ? (
                    <ul className="finance-list">
                      {d.topDebtors.map((t) => (
                        <li key={t.studentNumber}>
                          <div>
                            <Link className="text-link" href={`/admin/students/${encodeURIComponent(t.studentNumber)}`}>
                              {t.name}
                            </Link>
                            <small>
                              {t.studentNumber}
                              {t.overdue > 0 ? ` · ${usd(t.overdue)} overdue` : ''}
                            </small>
                          </div>
                          <strong className={t.overdue > 0 ? 'finance-overdue-text' : undefined}>{usd(t.balance)}</strong>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="finance-empty">Nobody owes anything.</p>
                  )}
                </section>
              </div>
            </>
          )
        })()
      )}
    </section>
  )
}
