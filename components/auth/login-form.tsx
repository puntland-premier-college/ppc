"use client"

import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react"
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
      <div className="login-form">
        <header className="login-head">
          <h1>You’re signed in</h1>
          <p>
            Signed in as <strong>{signedInEmail}</strong>.
          </p>
        </header>
        {continueHref ? (
          <a className="login-submit" href={continueHref}>
            Continue to my portal
          </a>
        ) : (
          <p className="login-alert" role="alert">
            This account does not have a student, instructor or admin role yet. Contact the college office.
          </p>
        )}
        <form action={signOut}>
          <button className="login-secondary" type="submit">
            Sign out and use another account
          </button>
        </form>
      </div>
    )
  }

  const alert = signInError ?? (mode === "reset" ? resetState.error : null) ?? notice ?? (!configured ? configMessage : null)

  const busy = !configured || pendingSignIn

  return (
    <div className="login-form">
      <header className="login-head">
        <h1>{mode === "sign-in" ? "Sign in to your account" : "Reset your password"}</h1>
        <p>
          {mode === "sign-in"
            ? "Welcome back. Enter the email and password the college gave you."
            : "Enter your account email and we’ll send you a link to choose a new password."}
        </p>
      </header>

      {alert ? (
        <p className="login-alert" role="alert">
          {alert}
        </p>
      ) : null}
      {mode === "reset" && resetState.message ? (
        <p className="login-success" role="status">
          {resetState.message}
        </p>
      ) : null}

      {mode === "sign-in" ? (
        <form className="login-fields" method="post" onSubmit={onSignIn} noValidate>
          <label className="login-field">
            <span>Email address</span>
            <span className="login-input">
              <Mail aria-hidden />
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                disabled={busy}
              />
            </span>
          </label>
          <div className="login-field">
            <span className="login-label-row">
              <label htmlFor="login-password">Password</label>
              <button className="login-link" type="button" onClick={() => setMode("reset")}>
                Forgot password?
              </button>
            </span>
            <span className="login-input">
              <Lock aria-hidden />
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                disabled={busy}
              />
              <button
                type="button"
                className="login-eye"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                disabled={busy}
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </span>
          </div>
          <button className="login-submit" type="submit" disabled={busy || !hydrated}>
            {pendingSignIn ? (
              <>
                <Loader2 className="login-spin" aria-hidden /> Signing in…
              </>
            ) : (
              "Sign in"
            )}
          </button>
        </form>
      ) : (
        <form className="login-fields" action={resetAction}>
          <label className="login-field">
            <span>Email address</span>
            <span className="login-input">
              <Mail aria-hidden />
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                disabled={!configured || resetPending}
              />
            </span>
          </label>
          <button className="login-submit" type="submit" disabled={!configured || resetPending}>
            {resetPending ? "Sending…" : "Send reset link"}
          </button>
          <button className="login-secondary" type="button" onClick={() => setMode("sign-in")}>
            <ArrowLeft aria-hidden /> Back to sign in
          </button>
        </form>
      )}

      <p className="login-help">
        Trouble signing in? Contact the college registration office for help with your account.
      </p>
    </div>
  )
}
