import Link from 'next/link'

import { PortalHeader } from '@/components/auth/portal-header'
import { siteConfig } from '@/config/site'
import { getWebsiteUrl } from '@/lib/settings/website'

export default async function NotFound() {
  const websiteUrl = await getWebsiteUrl()
  return (
    <div className="auth-page not-found-page">
      <PortalHeader />
      <main className="auth-main not-found-main">
        <section className="auth-card not-found-card" aria-labelledby="not-found-title">
          <div className="eyebrow orange-text">{siteConfig.fullName}</div>
          <p className="not-found-code" aria-hidden="true">
            404
          </p>
          <h1 id="not-found-title">Page not found</h1>
          <p>
            The page you requested does not exist, or the record is no longer available. Check the address, or
            continue from one of the links below.
          </p>
          <div className="not-found-actions">
            <Link className="button" href="/">
              Go to my portal
            </Link>
            {websiteUrl ? (
              <a className="outline-button" href={websiteUrl}>
                College website
              </a>
            ) : (
              <Link className="outline-button" href="/login">
                Sign in
              </Link>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
