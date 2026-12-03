import { Lock } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { allows, ADMIN_SECTIONS, type AdminSection } from '@/lib/admin/permissions'
import { getPortalSession } from '@/lib/auth/access'

/**
 * Server gate for one admin section. Used by each section's layout.tsx so it also
 * runs on client-side navigation (a shared parent layout would not re-render).
 * Actions are checked again on the server and, for money/certificates/settings/staff,
 * in the database.
 */
export async function AdminSectionGuard({ section, children }: { section: AdminSection; children: ReactNode }) {
  const session = await getPortalSession()
  const level = session?.adminPermissions?.[section]
  if (session && (!session.adminPermissions || allows(level, 'view'))) return <>{children}</>
  const label = ADMIN_SECTIONS.find((s) => s.key === section)?.label ?? section
  return (
    <section className="dashboard-content">
      <div className="admin-no-access">
        <Lock aria-hidden />
        <h1>No access to {label}</h1>
        <p>Your staff role does not include this part of the admin portal. Ask a Super Admin if you need it.</p>
        <Link className="button" href="/admin">
          Go to overview
        </Link>
      </div>
    </section>
  )
}
