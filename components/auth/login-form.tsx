"use client"

import { Eye, EyeOff } from "lucide-react"
import { useActionState, useEffect, useState, type FormEvent } from "react"

import { requestPasswordReset, signOut, type AuthActionState } from "@/lib/auth/actions"
import { signInErrorMessage } from "@/lib/auth/errors"
import { safeNextPath } from "@/lib/auth/redirect"
import { createClient } from "@/lib/supabase/client"

const initialState: AuthActionState = {}

export function LoginForm({
  next,
  configured,
  configMessage,
  notice,
  signedInEmail,
  continueHref,
}: {
  next: string
  configured: boolean
  configMessage: string | null
  notice: string | null
  signedInEmail: string | null
  continueHref: string | null
}) {
  const [mode, setMode] = useState<"sign-in" | "reset">("sign-in")
  const [signInError, setSignInError] = useState<string | null>(null)
  const [pendingSignIn, setPendingSignIn] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  // Until React is ready, a submit would fall back to a native form post; keep sign-in disabled.
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  const [resetState, resetAction, resetPending] = useActionState(requestPasswordReset, initialState)
  const destination = safeNextPath(next)

  async function onSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSignInError(null)
    if (!configured) {
      setSignInError(configMessage)
      return
    }
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get("email") ?? "").trim()
    const password = String(formData.get("password") ?? "")
    if (!email || !password) {
      setSignInError("Enter your email and password.")
      return
    }
    setPendingSignIn(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) {
        setSignInError(signInErrorMessage(error.code))
        return
      }
      window.location.assign(destination)
    } catch {
      setSignInError(configMessage ?? "Sign-in could not be completed. Try again.")
    } finally {
      setPendingSignIn(false)
    }
  }

  if (signedInEmail) {
    return (
      <div className="auth-form">
        <p className="auth-status">Signed in as {signedInEmail}.</p>
        {continueHref ? (
          <a className="button" href={continueHref}>
            Continue
          </a>
        ) : (
          <p className="auth-status">This account does not have a student, instructor, or admin role yet.</p>
        )}
        <form action={signOut}>
          <button className="outline-button" type="submit">
            Sign out
          </button>
        </form>
      </div>
    )
  }

  const alert = signInError ?? (mode === "reset" ? resetState.error : null) ?? notice ?? (!configured ? configMessage : null)

  return (
    <>
      {alert ? (
        <p className="auth-error" role="alert">
          {alert}
        </p>
      ) : null}
      {mode === "reset" && resetState.message ? (
        <p className="auth-status" role="status">
          {resetState.message}
        </p>
      ) : null}
      {mode === "sign-in" ? (
        <form className="auth-form" method="post" onSubmit={onSignIn}>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required disabled={!configured || pendingSignIn} />
          </label>
          <label>
            Password
            <span className="auth-password-field">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                disabled={!configured || pendingSignIn}
              />
              <button
                type="button"
                className="auth-password-toggle"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                disabled={!configured || pendingSignIn}
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </span>
          </label>
          <button className="button" type="submit" disabled={!configured || pendingSignIn || !hydrated}>
            {pendingSignIn ? "Signing in…" : "Sign in"}
          </button>
        </form>
      ) : (
        <form className="auth-form" action={resetAction}>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required disabled={!configured || resetPending} />
          </label>
          <button className="button" type="submit" disabled={!configured || resetPending}>
            {resetPending ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
      <button className="auth-switch" type="button" onClick={() => setMode(mode === "sign-in" ? "reset" : "sign-in")}>
        {mode === "sign-in" ? "Forgot password?" : "Back to sign in"}
      </button>
    </>
  )
}
