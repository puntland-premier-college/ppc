'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const items = [
  { href: '/admin/academics/faculties', label: 'Faculties' },
  { href: '/admin/academics/departments', label: 'Departments' },
  { href: '/admin/academics/programs', label: 'Programs' },
  { href: '/admin/academics/academic-years', label: 'Academic Years' },
  { href: '/admin/academics/semesters', label: 'Semesters' },
]

export function AcademicsSubNav() {
  const pathname = usePathname()
  return (
    <div className="enrollment-tabs finance-subnav" role="navigation" aria-label="Academic sections">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={pathname.startsWith(item.href) ? 'active' : ''}
        >
          {item.label}
        </Link>
      ))}
    </div>
  )
}
