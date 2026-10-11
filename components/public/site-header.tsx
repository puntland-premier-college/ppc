'use client'

import { ArrowRight, Menu, X } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { Logo } from '@/components/brand/logo'

const sectionLinks = [
  { href: '/#programs', label: 'Programs' },
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/#about', label: 'About PPC' },
]

const portalLinks = [
  { href: '/instructor', label: 'Instructor portal' },
  { href: '/admin', label: 'Admin portal' },
  { href: '/student', label: 'Student login' },
]

export function SiteHeader() {
  const [open, setOpen] = useState(false)
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" aria-label="PPC home">
          <Logo />
        </Link>
        <nav id="primary-navigation" className={open ? 'main-nav open' : 'main-nav'} aria-label="Primary navigation">
          {sectionLinks.map((link) => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)}>
              {link.label}
            </a>
          ))}
          <button className="mobile-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <X />
          </button>
        </nav>
        <div className="header-actions">
          {portalLinks.map((link) => (
            <Link key={link.href} className="link-button" href={link.href}>
              {link.label}
            </Link>
          ))}
          <a className="button button-small" href="/#programs">
            Explore programs <ArrowRight />
          </a>
        </div>
        <button
          className="menu-button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="primary-navigation"
        >
          <Menu />
        </button>
      </div>
    </header>
  )
}
