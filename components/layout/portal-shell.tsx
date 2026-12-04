'use client'

import { Bell, ChevronDown, Menu, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'

import { Logo } from '@/components/brand/logo'
import { signOut } from '@/lib/auth/actions'
import {
  isNavGroupActive,
  isNavItemActive,
  portalNavigation,
  type NavItem,
  type Portal,
} from '@/config/navigation'
import { canOpenAdminPath, type AdminPermissions } from '@/lib/admin/permissions'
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
  /** Admin staff permissions: hides sections the person cannot open. */
  adminPermissions?: AdminPermissions
  /** Public college website (separate project) for "Back to website"; hidden when null. */
  websiteUrl?: string | null
  children: ReactNode
}

/** Keeps only the links this person may open; drops groups left empty. */
function visibleItems(items: NavItem[], permissions?: AdminPermissions): NavItem[] {
  if (!permissions) return items
  const ok = (href?: string) => !href || canOpenAdminPath(href, permissions)
  return items.flatMap((item) => {
    if (item.children?.length) {
      const children = item.children.filter((child) => ok(child.href))
      return children.length ? [{ ...item, children }] : []
    }
    return ok(item.href) ? [item] : []
  })
}

function SidebarLink({
  item,
  active,
  onNavigate,
}: {
  item: NavItem
  active: boolean
  onNavigate?: () => void
}) {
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
  if (/^https?:\/\//.test(item.href)) {
    return (
      <a href={item.href} className={className}>
        <Icon /> {item.label}
      </a>
    )
  }
  return (
    <Link
      href={item.href}
      className={className}
      aria-current={active ? 'page' : undefined}
      onClick={onNavigate}
    >
      <Icon /> {item.label}
    </Link>
  )
}

function SidebarGroup({
  item,
  root,
  pathname,
  onNavigate,
}: {
  item: NavItem
  root: string
  pathname: string
  onNavigate?: () => void
}) {
  const Icon = item.icon
  const children = item.children ?? []
  const groupActive = isNavGroupActive(pathname, item, root)
  const [open, setOpen] = useState(groupActive)

  useEffect(() => {
    if (groupActive) setOpen(true)
  }, [groupActive])

  return (
    <div className={cn('side-group', groupActive && 'active')}>
      <button
        type="button"
        className={cn('side-link side-group-toggle', groupActive && 'active')}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <Icon />
        <span>{item.label}</span>
        <ChevronDown className={cn('side-group-chevron', open && 'open')} />
      </button>
      {open ? (
        <div className="side-group-children" role="group" aria-label={item.label}>
          {children.map((child) => (
            <Link
              key={child.label}
              href={child.href || '#'}
              className={cn(
                'side-link side-sublink',
                child.href && isNavItemActive(pathname, child.href, root) && 'active',
              )}
              aria-current={
                child.href && isNavItemActive(pathname, child.href, root) ? 'page' : undefined
              }
              onClick={onNavigate}
            >
              {child.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function PortalShell({ portal, user, className, adminPermissions, websiteUrl, children }: PortalShellProps) {
  const pathname = usePathname()
  const navigation = portalNavigation[portal]
  const isAvatarAccented = portal !== 'student'
  const sidebarId = 'portal-sidebar'
  const [navOpen, setNavOpen] = useState(false)

  // Close the mobile drawer after client-side navigation.
  useEffect(() => {
    setNavOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!navOpen) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setNavOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [navOpen])

  function closeNav() {
    setNavOpen(false)
  }

  const profileContent = (
    <>
      <span className={cn('avatar', isAvatarAccented && 'instructor-avatar')}>{user.initials}</span>
      <span className="profile-name">{user.name}</span>
      <ChevronDown />
    </>
  )

  return (
    <div className={cn('dashboard-shell', className, navOpen && 'nav-open')}>
      {navOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={closeNav}
        />
      ) : null}

      <aside
        id={sidebarId}
        className={cn('dashboard-sidebar', navOpen && 'is-open')}
        aria-hidden={false}
      >
        <div className="sidebar-logo">
          <Logo compact />
          <button
            type="button"
            className="sidebar-drawer-close"
            aria-label="Close navigation menu"
            onClick={closeNav}
          >
            <X />
          </button>
        </div>
        <div className="sidebar-label">{navigation.label}</div>
        <nav aria-label={navigation.label} className="sidebar-nav">
          {visibleItems(navigation.main, adminPermissions).map((item) =>
            item.children?.length ? (
              <SidebarGroup
                key={item.label}
                item={item}
                root={navigation.root}
                pathname={pathname}
                onNavigate={closeNav}
              />
            ) : (
              <SidebarLink
                key={item.label}
                item={item}
                active={!!item.href && isNavItemActive(pathname, item.href, navigation.root)}
                onNavigate={closeNav}
              />
            ),
          )}
        </nav>
        <div className="sidebar-bottom">
          {visibleItems(navigation.footer, adminPermissions)
            .flatMap((item) =>
              item.href === 'website:' ? (websiteUrl ? [{ ...item, href: websiteUrl }] : []) : [item],
            )
            .map((item) => (
            <SidebarLink
              key={item.label}
              item={item}
              active={!!item.href && isNavItemActive(pathname, item.href, navigation.root)}
              onNavigate={closeNav}
            />
          ))}
        </div>
      </aside>

      <main className="dashboard-main">
        <div className="dashboard-top">
          <button
            type="button"
            className="portal-nav-toggle"
            aria-label={navOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={navOpen}
            aria-controls={sidebarId}
            onClick={() => setNavOpen((open) => !open)}
          >
            {navOpen ? <X /> : <Menu />}
          </button>
          <Link className="mobile-dashboard-brand" href={navigation.root} aria-label="Go to overview">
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
