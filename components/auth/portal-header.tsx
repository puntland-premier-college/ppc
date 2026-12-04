import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

import { siteConfig } from '@/config/site'
import { getWebsiteUrl } from '@/lib/settings/website'

/** Slim header for sign-in and other account pages of the portal. */
export async function PortalHeader() {
  const websiteUrl = await getWebsiteUrl()
  return (
    <header className="portal-auth-header">
      <div className="portal-auth-header-inner">
        <Link className="portal-auth-brand" href="/login">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={siteConfig.logo} alt="" width={40} height={40} />
          <span>
            <strong>{siteConfig.fullName}</strong>
            <small>Student &amp; staff portal</small>
          </span>
        </Link>
        {websiteUrl ? (
          <a className="portal-auth-back" href={websiteUrl}>
            <ArrowLeft size={16} aria-hidden /> Back to website
          </a>
        ) : null}
      </div>
    </header>
  )
}
