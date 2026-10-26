/**
 * Server-only account provisioning API.
 *
 * Do not import from Client Components or `lib/supabase/client.ts`.
 * Client Components may import named Server Actions from
 * `@/lib/provisioning/actions` only.
 */

export {
  provisionErrorNotice,
  provisionSuccessNotice,
  type ProvisionActionFailure,
  type ProvisionActionResult,
  type ProvisionActionSuccess,
} from "@/lib/provisioning/action-result"
export {
  areProvisioningWritesEnabled,
  getProvisioningWriteGate,
  mapAccountStatus,
  parseCityCountry,
  toSafeActionResult,
  PROVISIONING_WRITES_ENV,
  PROVISIONING_WRITES_VALUE,
} from "@/lib/provisioning/admin-actions"
export { authorizeAdminCaller } from "@/lib/provisioning/authorize"
export {
  allocateInstructorNumber,
  allocateStudentNumber,
  compensatePartialProvision,
  provisionAccount,
  provisionInstructor,
  provisionStudent,
  type ProvisioningDeps,
} from "@/lib/provisioning/service"
export {
  PROVISIONABLE_ROLES,
  type ProvisionFailure,
  type ProvisionInput,
  type ProvisionResult,
  type ProvisionSuccess,
  type ProvisionableRole,
} from "@/lib/provisioning/types"
export {
  validateProvisionInput,
  validateTypedProvisionInput,
  type ValidationResult,
} from "@/lib/provisioning/validate"
