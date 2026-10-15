'use client'

import { Bell, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

import { Logo } from '@/components/brand/logo'
import { signOut } from '@/lib/auth/actions'
import { isNavItemActive, portalNavigation, type NavItem, type Portal } from '@/config/navigation'
import { cn } from '@/lib/utils'

export interface PortalUser {
  name: string
  initials: string
  /** Where the profile chip in the top bar links to. Omit for a static chip. */
  href?: string
  label?: string
}

interface PortalShellProps {
  portal: Portal
  user: PortalUser
  className?: string
  children: ReactNode
}

function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon
  const className = cn('side-link', active && 'active')
  if (item.action === 'signOut') {
    return (
      <form action={signOut} className="contents">
        <button type="submit" className={className} aria-label="Sign out">
          <Icon /> {item.label}
        </button>
      </form>
    )
  }
  if (!item.href) {
    return (
      <button type="button" className={className} aria-disabled="true">
        <Icon /> {item.label}
      </button>
    )
  }
  return (
    <Link href={item.href} className={className} aria-current={active ? 'page' : undefined}>
      <Icon /> {item.label}
    </Link>
  )
}

export function PortalShell({ portal, user, className, children }: PortalShellProps) {
  const pathname = usePathname()
  const navigation = portalNavigation[portal]
  const isAvatarAccented = portal !== 'student'

  const profileContent = (
    <>
      <span className={cn('avatar', isAvatarAccented && 'instructor-avatar')}>{user.initials}</span>
      <span className="profile-name">{user.name}</span>
      <ChevronDown />
    </>
  )

  return (
    <div className={cn('dashboard-shell', className)}>
      <aside className="dashboard-sidebar">
        <div className="sidebar-logo">
          <Logo compact />
        </div>
        <div className="sidebar-label">{navigation.label}</div>
        <nav aria-label={navigation.label} className="contents">
          {navigation.main.map((item) => (
            <SidebarLink key={item.label} item={item} active={!!item.href && isNavItemActive(pathname, item.href, navigation.root)} />
          ))}
        </nav>
        <div className="sidebar-bottom">
          {navigation.footer.map((item) => (
            <SidebarLink key={item.label} item={item} active={false} />
          ))}
        </div>
      </aside>
      <main className="dashboard-main">
        <div className="dashboard-top">
          <Link className="mobile-dashboard-brand" href="/" aria-label="Back to website">
            <Logo compact />
          </Link>
          <div className="top-spacer" />
          <button className="icon-button" aria-label="Notifications">
            <Bell />
            <i />
          </button>
          {user.href ? (
            <Link className="profile profile-button" href={user.href} aria-label={user.label}>
              {profileContent}
            </Link>
          ) : (
            <div className="profile">{profileContent}</div>
          )}
        </div>
        {children}
      </main>
    </div>
  )
}
