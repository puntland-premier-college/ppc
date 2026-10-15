import type { ProvisionFailure, ProvisionableRole } from "@/lib/provisioning/types"

/** Safe client-visible success payload from provisioning Server Actions. */
export type ProvisionActionSuccess = {
  ok: true
  role: ProvisionableRole
  email: string
  userId: string
  message: string
  studentNumber?: string
  instructorNumber?: string
}

/** Safe client-visible failure payload — never includes passwords or secrets. */
export type ProvisionActionFailure = {
  ok: false
  code: ProvisionFailure["code"]
  message: string
  compensated?: boolean
}

export type ProvisionActionResult = ProvisionActionSuccess | ProvisionActionFailure

/** Map a successful provision result into the UI success notice text. */
export function provisionSuccessNotice(
  result: ProvisionActionSuccess,
): string {
  return result.message
}

/** Map a failed provision result into the UI error notice text. */
export function provisionErrorNotice(result: ProvisionActionFailure): string {
  return result.message
}
