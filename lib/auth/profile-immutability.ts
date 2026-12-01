/**
 * Mirrors public.enforce_profile_immutable_identity_fields().
 *
 * is_admin() is has_role('admin') on auth.uid(). The service-role JWT has no
 * subject, so is_admin() is false for createPrivilegedClient() requests.
 * Bypass requires Postgres current_user = 'service_role' after PostgREST
 * SET ROLE from the verified service-role key. Client role fields are ignored.
 */

export type ProfileImmutableChange = {
  idChanged: boolean
  statusChanged: boolean
  mustChangePasswordChanged: boolean
}

export type ProfileImmutableActor = {
  /** Result of public.is_admin() for this request. */
  isAdmin: boolean
  /**
   * Postgres current_user. Only 'service_role' bypasses when isAdmin is false.
   * Do not pass user_metadata, form fields, or a client-claimed role here.
   */
  currentUser: string
}

export function profileImmutableFieldChangeAllowed(
  actor: ProfileImmutableActor,
  change: ProfileImmutableChange,
): boolean {
  if (actor.isAdmin) return true
  if (actor.currentUser === "service_role") return true
  return (
    !change.idChanged &&
    !change.statusChanged &&
    !change.mustChangePasswordChanged
  )
}
