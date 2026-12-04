import { ArrowLeft, BookOpenCheck, ClipboardCheck, GraduationCap, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'

import { siteConfig } from '@/config/site'
import { getWebsiteUrl } from '@/lib/settings/website'

const FEATURES = [
  { icon: BookOpenCheck, title: 'Courses & lessons', text: 'Study your course materials and videos anywhere.' },
  { icon: ClipboardCheck, title: 'Assignments & exams', text: 'Submit work, sit exams and see your marks.' },
  { icon: GraduationCap, title: 'Results & certificates', text: 'Track progress, attendance, fees and awards.' },
]

/** Split-screen frame for sign-in and other account pages of the portal. */
export async function AuthLayout({ children }: { children: ReactNode }) {
  const websiteUrl = await getWebsiteUrl()
  const year = new Date().getFullYear()

  return (
    <div className="login-shell">
      <aside className="login-brand" aria-label={siteConfig.fullName}>
        <div className="login-brand-top">
          <span className="login-logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={siteConfig.logo} alt="" width={52} height={52} />
          </span>
          <span className="login-brand-name">
            <strong>{siteConfig.fullName}</strong>
            <small>Student &amp; staff portal</small>
          </span>
        </div>

        <div className="login-brand-copy">
          <h2>Everything for your studies, in one place.</h2>
          <p>Students, instructors and staff sign in here with the account issued by the college.</p>
          <ul>
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span aria-hidden>
                  <Icon size={20} />
                </span>
                <div>
                  <strong>{title}</strong>
                  <small>{text}</small>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="login-brand-foot">
          © {year} {siteConfig.fullName}
        </p>
      </aside>

      <main className="login-main">
        <div className="login-topbar">
          <span className="login-mobile-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={siteConfig.logo} alt="" width={36} height={36} />
            <strong>{siteConfig.name} Portal</strong>
          </span>
          {websiteUrl ? (
            <a className="login-back" href={websiteUrl}>
              <ArrowLeft size={16} aria-hidden /> Back to website
            </a>
          ) : null}
        </div>

        <div className="login-panel">{children}</div>

        <p className="login-secure">
          <ShieldCheck size={15} aria-hidden /> Secure sign-in · Accounts are issued by {siteConfig.name}. Public
          registration is closed.
        </p>
      </main>
    </div>
  )
}
