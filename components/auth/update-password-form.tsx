"use client"

import { useActionState } from "react"

import { updatePassword, type AuthActionState } from "@/lib/auth/actions"

const initialState: AuthActionState = {}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialState)

  return (
    <form className="auth-form" action={action}>
      {state.error ? (
        <p className="auth-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <label>
        New password
        <input name="password" type="password" autoComplete="new-password" minLength={8} required disabled={pending} />
      </label>
      <label>
        Confirm password
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required disabled={pending} />
      </label>
      <button className="button" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Update password"}
      </button>
    </form>
  )
}
