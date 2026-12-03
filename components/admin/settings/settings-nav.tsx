'use client'

import { Award, Building2, CreditCard, ShieldCheck, UserRound, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

import { allows, type AdminPermissions } from '@/lib/admin/permissions'
import { SETTINGS_SECTIONS } from '@/lib/settings/schema'

const ICONS: Record<string, ReactNode> = {
  general: <Building2 aria-hidden />,
  payments: <CreditCard aria-hidden />,
  certificates: <Award aria-hidden />,
  users: <Users aria-hidden />,
  roles: <ShieldCheck aria-hidden />,
  account: <UserRound aria-hidden />,
}

export function SettingsNav({ permissions }: { permissions?: AdminPermissions }) {
  const pathname = usePathname()
  const sections = SETTINGS_SECTIONS.filter(
    (s) => !s.section || !permissions || allows(permissions[s.section], 'view'),
  )
  return (
    <nav className="settings-nav" aria-label="Settings sections">
      {sections.map((s) => {
        const href = `/admin/settings/${s.slug}`
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link key={s.slug} href={href} className={active ? 'is-active' : undefined} aria-current={active ? 'page' : undefined}>
            <span className="settings-nav-icon">{ICONS[s.slug]}</span>
            <span>
              <strong>{s.label}</strong>
              <small>{s.description}</small>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
