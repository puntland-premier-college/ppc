'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const items = [
  { href: '/admin/finance', label: 'Overview', exact: true },
  { href: '/admin/finance/fees', label: 'Fee Structures' },
  { href: '/admin/finance/invoices', label: 'Invoices' },
  { href: '/admin/finance/payments', label: 'Payments' },
  { href: '/admin/finance/receipts', label: 'Receipts' },
]

export function FinanceSubNav() {
  const pathname = usePathname()
  return (
    <div className="enrollment-tabs finance-subnav" role="navigation" aria-label="Finance sections">
      {items.map((item) => (
        <Link key={item.href} href={item.href} className={('exact' in item ? pathname === item.href : pathname.startsWith(item.href)) ? 'active' : ''}>
          {item.label}
        </Link>
      ))}
    </div>
  )
}
