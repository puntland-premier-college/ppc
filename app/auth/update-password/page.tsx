import Link from "next/link"

import { UpdatePasswordForm } from "@/components/auth/update-password-form"
import { SiteHeader } from "@/components/public/site-header"
import { readPublicSupabaseEnv } from "@/lib/auth/env"
import { getSignedInEmail } from "@/lib/auth/session"

export const metadata = {
  title: "Update password",
  description: "Choose a new PPC password.",
}

export const dynamic = "force-dynamic"

export default async function UpdatePasswordPage() {
  const env = readPublicSupabaseEnv()
  const email = env.ok ? await getSignedInEmail() : null

  return (
    <div className="auth-page">
      <div className="ppc-landing" data-theme="light">
        <SiteHeader />
      </div>
      <main className="auth-main">
        <section className="auth-card">
          <div className="eyebrow orange-text">Puntland Premier College</div>
          <h1>Update password</h1>
          {!env.ok ? (
            <p className="auth-error" role="alert">
              {env.message}
            </p>
          ) : email ? (
            <>
              <p>Choose a new password for {email}.</p>
              <UpdatePasswordForm />
            </>
          ) : (
            <>
              <p className="auth-error" role="alert">
                This reset link has expired. Request a new one.
              </p>
              <Link className="button" href="/login">
                Back to sign in
              </Link>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
