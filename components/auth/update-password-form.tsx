"use client"

import { Lock } from "lucide-react"
import { useActionState } from "react"

import { updatePassword, type AuthActionState } from "@/lib/auth/actions"

const initialState: AuthActionState = {}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, initialState)

  return (
    <form className="login-fields" action={action}>
      {state.error ? (
        <p className="login-alert" role="alert">
          {state.error}
        </p>
      ) : null}
      <label className="login-field">
        <span>New password</span>
        <span className="login-input">
          <Lock aria-hidden />
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            minLength={8}
            required
            disabled={pending}
          />
        </span>
      </label>
      <label className="login-field">
        <span>Confirm new password</span>
        <span className="login-input">
          <Lock aria-hidden />
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            placeholder="Type it again"
            minLength={8}
            required
            disabled={pending}
          />
        </span>
      </label>
      <button className="login-submit" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  )
}
