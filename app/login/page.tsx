import { LoginForm } from "@/components/auth/login-form"
import { AuthLayout } from "@/components/auth/auth-layout"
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
    <AuthLayout>
      <LoginForm
        next={next}
        configured={env.ok}
        configMessage={env.ok ? null : env.message}
        notice={loginNotice(params.error)}
        signedInEmail={session?.email ?? null}
        continueHref={continueHref}
      />
    </AuthLayout>
  )
}
