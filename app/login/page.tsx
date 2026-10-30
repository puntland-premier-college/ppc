import { LoginForm } from "@/components/auth/login-form"
import { SiteHeader } from "@/components/public/site-header"
import { loginNotice } from "@/lib/auth/errors"
import { readPublicSupabaseEnv } from "@/lib/auth/env"
import { getPortalSession } from "@/lib/auth/access"
import { continueTarget } from "@/lib/auth/roles"
import { safeNextPath } from "@/lib/auth/redirect"

export const metadata = {
  title: "Sign in",
  description: "Sign in to Puntland Premier College.",
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>
}) {
  const params = await searchParams
  const next = safeNextPath(params.next)
  const env = readPublicSupabaseEnv()
  const session = env.ok ? await getPortalSession() : null
  const continueHref = session ? continueTarget(session.roles, next) : null

  return (
    <div className="auth-page">
      <div className="ppc-landing" data-theme="light">
        <SiteHeader />
      </div>
      <main className="auth-main">
        <section className="auth-card">
          <div className="eyebrow orange-text">Puntland Premier College</div>
          <h1>Sign in</h1>
          <p>Accounts are issued by PPC. Public registration is closed.</p>
          <LoginForm
            next={next}
            configured={env.ok}
            configMessage={env.ok ? null : env.message}
            notice={loginNotice(params.error)}
            signedInEmail={session?.email ?? null}
            continueHref={continueHref}
          />
        </section>
      </main>
    </div>
  )
}
