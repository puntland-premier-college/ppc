import matrix from "../matrix/rls-matrix.json"

export type MatrixCase = {
  id: string
  layer: string
  actor: string
  table: string
  operation: string
  expected: "allow" | "deny" | "privilege_deny"
  executableNow: boolean
  blockedBy?: string[]
  requirement: string
}

export type RlsMatrix = {
  version: number
  project: string
  environment: string
  notes: string[]
  cases: MatrixCase[]
}

export const rlsMatrix = matrix as RlsMatrix

export function executableCases(): MatrixCase[] {
  return rlsMatrix.cases.filter((c) => c.executableNow)
}

export function deferredCases(): MatrixCase[] {
  return rlsMatrix.cases.filter((c) => !c.executableNow)
}
