import Link from "next/link"

import { UpdatePasswordForm } from "@/components/auth/update-password-form"
import { AuthLayout } from "@/components/auth/auth-layout"
import { readPublicSupabaseEnv } from "@/lib/auth/env"
import { getSignedInEmail } from "@/lib/auth/session"

export const metadata = {
  title: "Update password",
  description: "Choose a new PPC password.",
}

export const dynamic = "force-dynamic"

export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>
}) {
  const env = readPublicSupabaseEnv()
  const email = env.ok ? await getSignedInEmail() : null
  const params = await searchParams
  const firstLogin = params.reason === "first-login"

  return (
    <AuthLayout>
      <div className="login-form">
        <header className="login-head">
          <h1>{firstLogin ? "Set a new password" : "Choose a new password"}</h1>
          {env.ok && email ? (
            <p>
              {firstLogin
                ? `For security, choose your own password before continuing as ${email}.`
                : `Choose a new password for ${email}.`}
            </p>
          ) : null}
        </header>
        {!env.ok ? (
          <p className="login-alert" role="alert">
            {env.message}
          </p>
        ) : email ? (
          <UpdatePasswordForm />
        ) : (
          <>
            <p className="login-alert" role="alert">
              This reset link has expired. Request a new one from the sign-in page.
            </p>
            <Link className="login-submit" href="/login">
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </AuthLayout>
  )
}
