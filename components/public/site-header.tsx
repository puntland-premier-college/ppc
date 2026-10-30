'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import '@/app/landing.css'

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/#about', label: 'About' },
  { href: '/#programs', label: 'Programs' },
  { href: '/#admissions', label: 'Admissions' },
  { href: '/#life', label: 'Student Life' },
] as const

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header>
      <div className="wrap bar">
        <Link className="brand" href="/">
          <Image src="/images/landing/logo.png" alt="" width={48} height={48} />
          <span>
            Puntland Premier
            <br />
            College
          </span>
        </Link>

        <button
          type="button"
          className="menu"
          aria-expanded={menuOpen}
          aria-controls="ppc-public-nav"
          onClick={() => setMenuOpen((open) => !open)}
        >
          Menu
        </button>

        <nav
          id="ppc-public-nav"
          className={menuOpen ? 'open' : undefined}
          aria-label="Main"
        >
          <ul>
            {NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} onClick={closeMenu}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="actions">
          <Link className="sp link" href="/login">
            Student Portal
          </Link>
            <Link className="btn btn-p" href="/#contact">
              Contact PPC
            </Link>
        </div>
      </div>
    </header>
  )
}
