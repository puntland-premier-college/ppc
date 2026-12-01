/**
 * Local-only provisioning E2E helpers.
 * Fail-closed: loopback API URL, project_id=ppc, service-role JWT must not
 * target a hosted project ref. Never logs secrets or passwords.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import type { PortalSession } from "@/lib/auth/access"
import { ensureLocalSecurityEnvLoaded } from "@/tests/security/helpers/load-local-env"
import {
  assertPpcProjectId,
  assertServiceRoleJwtShape,
  sanitizeSecretEnvValue,
} from "@/tests/security/fixtures/service-role"
export const LOCAL_API_URLS = new Set([
  "http://127.0.0.1:54321",
  "http://localhost:54321",
])

export const LOCAL_PROVISIONING_E2E_FLAG = "PPC_ALLOW_LOCAL_PROVISIONING_E2E"
export const LOCAL_PROVISIONING_E2E_VALUE = "local-only"

/** Dedicated E2E identities — not production emails. */
export const E2E_CODES = {
  studentNumber: "PPC-2099-901",
  instructorNumber: "INS-2099-901",
  studentEmail: "e2e-provision-student@example.test",
  instructorEmail: "e2e-provision-instructor@example.test",
  compensationEmail: "e2e-provision-compensate@example.test",
  compensationStudentNumber: "PPC-2099-902",
} as const

export function isLocalProvisioningE2EOptIn(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): boolean {
  return env[LOCAL_PROVISIONING_E2E_FLAG]?.trim() === LOCAL_PROVISIONING_E2E_VALUE
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".")
  if (parts.length !== 3) {
    throw new Error("Service-role key must be a 3-segment JWT.")
  }
  const padded = parts[1] + "=".repeat((4 - (parts[1].length % 4)) % 4)
  const json = Buffer.from(
    padded.replace(/-/g, "+").replace(/_/g, "/"),
    "base64",
  ).toString("utf8")
  return JSON.parse(json) as Record<string, unknown>
}

/**
 * Refuse hosted project JWTs even when SUPABASE_URL is loopback.
 * Local demo keys use iss `supabase-demo` and typically omit `ref`.
 * Hosted keys carry a 20-char project `ref` (and often iss `supabase`).
 */
export function assertServiceRoleJwtIsNotHosted(
  token: string,
  hostedProjectRef?: string | null,
): void {
  assertServiceRoleJwtShape(token)
  const payload = decodeJwtPayload(token)
  const ref = typeof payload.ref === "string" ? payload.ref : ""
  const iss = typeof payload.iss === "string" ? payload.iss : ""

  if (hostedProjectRef && ref && ref === hostedProjectRef) {
    throw new Error(
      "Refusing hosted SUPABASE_SERVICE_ROLE_KEY for local provisioning E2E. Refresh SERVICE_ROLE_KEY from local `supabase status -o env` (unquoted).",
    )
  }

  // Fail closed on hosted-looking refs even when NEXT_PUBLIC points at loopback.
  if (ref && /^[a-z0-9]{20}$/.test(ref)) {
    throw new Error(
      "Refusing hosted-looking SUPABASE_SERVICE_ROLE_KEY (project ref present) for local provisioning E2E. Use the key from local `supabase status -o env`.",
    )
  }

  if (iss === "supabase" && ref.length > 0) {
    throw new Error(
      "Refusing hosted SUPABASE_SERVICE_ROLE_KEY for local provisioning E2E. Use the local supabase-demo service-role JWT from `supabase status`.",
    )
  }
}

export function hostedProjectRefFromPublicUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname
    const match = /^([a-z0-9]+)\.supabase\.co$/i.exec(host)
    return match ? match[1].toLowerCase() : null
  } catch {
    return null
  }
}

export type LocalProvisioningEnv = {
  supabaseUrl: string
  serviceRoleKey: string
}

/**
 * Load local privileged env for E2E only.
 * Requires opt-in. Forces loopback URL. Rejects hosted JWT refs.
 * Rejects PPC_SUPABASE_ENV=cloud. Never returns a loggable dump of the key.
 */
export function loadLocalProvisioningE2EEnv(): LocalProvisioningEnv {
  if (!isLocalProvisioningE2EOptIn()) {
    throw new Error(
      `Refusing local provisioning E2E. Set ${LOCAL_PROVISIONING_E2E_FLAG}=${LOCAL_PROVISIONING_E2E_VALUE} in the shell session only.`,
    )
  }

  ensureLocalSecurityEnvLoaded()
  assertPpcProjectId()

  const selected = process.env.PPC_SUPABASE_ENV?.trim().toLowerCase() ?? ""
  if (selected === "cloud") {
    throw new Error(
      "Refusing local provisioning E2E while PPC_SUPABASE_ENV=cloud. Switch to local.",
    )
  }

  const configuredLocalUrl = process.env.LOCAL_SUPABASE_URL?.trim() ?? ""
  if (configuredLocalUrl && !LOCAL_API_URLS.has(configuredLocalUrl)) {
    throw new Error(
      "Refusing local provisioning E2E: LOCAL_SUPABASE_URL must be loopback :54321.",
    )
  }

  // Always force loopback for this harness — never follow cloud / NEXT_PUBLIC URL.
  const supabaseUrl = "http://127.0.0.1:54321"

  const rawKey =
    process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY
  const serviceRoleKey = rawKey ? sanitizeSecretEnvValue(rawKey) : ""
  if (!serviceRoleKey) {
    throw new Error(
      "LOCAL_SUPABASE_SERVICE_ROLE_KEY is required for local provisioning E2E (from local supabase status).",
    )
  }

  const hostedRef =
    hostedProjectRefFromPublicUrl(
      process.env.CLOUD_SUPABASE_URL?.trim() ?? "",
    ) ||
    hostedProjectRefFromPublicUrl(
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "",
    )
  assertServiceRoleJwtIsNotHosted(serviceRoleKey, hostedRef)

  const anonRaw =
    process.env.LOCAL_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY
  const anon = anonRaw ? sanitizeSecretEnvValue(anonRaw) : ""
  if (anon && serviceRoleKey === anon) {
    throw new Error(
      "LOCAL_SUPABASE_SERVICE_ROLE_KEY must not equal LOCAL_SUPABASE_ANON_KEY.",
    )
  }

  return { supabaseUrl, serviceRoleKey }
}

/** Privileged client locked to loopback for E2E. */
export function createLocalProvisioningAdminClient(): SupabaseClient {
  const { supabaseUrl, serviceRoleKey } = loadLocalProvisioningE2EEnv()
  // Align process env for createPrivilegedClient consumers without touching files.
  process.env.PPC_SUPABASE_ENV = "local"
  process.env.LOCAL_SUPABASE_URL = supabaseUrl
  process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY = serviceRoleKey
  process.env.SUPABASE_URL = supabaseUrl
  process.env.SUPABASE_SERVICE_ROLE_KEY = serviceRoleKey
  process.env.PPC_ALLOW_ACCOUNT_PROVISIONING = "server"

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

export function adminPortalSession(): PortalSession {
  return {
    userId: "00000000-0000-4000-8000-0000000000ad",
    email: "e2e-admin@example.test",
    roles: ["admin"],
    displayName: "E2E Admin",
    initials: "EA",
    mustChangePassword: false,
  }
}

export function nonAdminPortalSession(
  role: "student" | "instructor",
): PortalSession {
  return {
    userId: "00000000-0000-4000-8000-0000000000st",
    email: `e2e-${role}@example.test`,
    roles: [role],
    displayName: `E2E ${role}`,
    initials: "E2",
    mustChangePassword: false,
  }
}

/**
 * Temporary password for E2E — from session env or generated in-memory.
 * Never logged.
 */
export function e2eTemporaryPassword(): string {
  const fromEnv = process.env.PPC_E2E_PROVISION_PASSWORD?.trim()
  if (fromEnv && fromEnv.length >= 8) return fromEnv
  return `E2e-Local-${Date.now().toString(36)}!aA1`
}

export async function cleanupProvisionedUser(
  admin: SupabaseClient,
  userId: string | undefined,
  role: "student" | "instructor",
): Promise<void> {
  if (!userId) return
  if (role === "student") {
    await admin.from("student_profiles").delete().eq("user_id", userId)
  } else {
    await admin.from("instructor_profiles").delete().eq("user_id", userId)
  }
  await admin.from("user_roles").delete().eq("user_id", userId)
  await admin.from("profiles").delete().eq("id", userId)
  await admin.auth.admin.deleteUser(userId)
}

export async function cleanupByEmail(
  admin: SupabaseClient,
  email: string,
  role: "student" | "instructor",
): Promise<void> {
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
  const match = data.users.find(
    (u) => (u.email ?? "").toLowerCase() === email.toLowerCase(),
  )
  if (match?.id) {
    await cleanupProvisionedUser(admin, match.id, role)
  }
}

export async function assertStudentGraph(
  admin: SupabaseClient,
  userId: string,
  studentNumber: string,
): Promise<void> {
  const { data: userData, error: userErr } =
    await admin.auth.admin.getUserById(userId)
  if (userErr || !userData.user) {
    throw new Error("Auth user missing after student provision.")
  }

  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("id,email")
    .eq("id", userId)
    .maybeSingle()
  if (profileErr || !profile) {
    throw new Error("profiles row missing after student provision.")
  }

  const { data: role, error: roleErr } = await admin
    .from("user_roles")
    .select("user_id,role")
    .eq("user_id", userId)
    .eq("role", "student")
    .maybeSingle()
  if (roleErr || !role) {
    throw new Error("user_roles(student) missing after student provision.")
  }

  const { data: student, error: studentErr } = await admin
    .from("student_profiles")
    .select("user_id,student_number")
    .eq("user_id", userId)
    .maybeSingle()
  if (studentErr || !student) {
    throw new Error("student_profiles row missing after student provision.")
  }
  if (student.student_number !== studentNumber) {
    throw new Error("student_number mismatch after student provision.")
  }
}

export async function assertInstructorGraph(
  admin: SupabaseClient,
  userId: string,
  instructorNumber: string,
): Promise<void> {
  const { data: userData, error: userErr } =
    await admin.auth.admin.getUserById(userId)
  if (userErr || !userData.user) {
    throw new Error("Auth user missing after instructor provision.")
  }

  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("id,email")
    .eq("id", userId)
    .maybeSingle()
  if (profileErr || !profile) {
    throw new Error("profiles row missing after instructor provision.")
  }

  const { data: role, error: roleErr } = await admin
    .from("user_roles")
    .select("user_id,role")
    .eq("user_id", userId)
    .eq("role", "instructor")
    .maybeSingle()
  if (roleErr || !role) {
    throw new Error("user_roles(instructor) missing after instructor provision.")
  }

  const { data: instructor, error: instructorErr } = await admin
    .from("instructor_profiles")
    .select("user_id,instructor_number")
    .eq("user_id", userId)
    .maybeSingle()
  if (instructorErr || !instructor) {
    throw new Error("instructor_profiles row missing after instructor provision.")
  }
  if (instructor.instructor_number !== instructorNumber) {
    throw new Error("instructor_number mismatch after instructor provision.")
  }
}

/** Preflight: local API reachable. Does not print secrets. */
export async function assertLocalApiReachable(url: string): Promise<void> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 3_000)
  try {
    const response = await fetch(`${url}/auth/v1/health`, {
      method: "GET",
      headers: { Apikey: "health-check-placeholder" },
      signal: controller.signal,
    })
    // Local auth health may return 401 without a key; any HTTP response means the API is up.
    void response.status
  } catch {
    throw new Error(
      `Local Supabase API is not reachable at ${url}. Start Docker Desktop and run \`pnpm dlx supabase start\`.`,
    )
  } finally {
    clearTimeout(timer)
  }
}

export function createFailingSpecializedClient(
  real: SupabaseClient,
): SupabaseClient {
  return new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "from") {
        return (table: string) => {
          const builder = target.from(table)
          if (table !== "student_profiles" && table !== "instructor_profiles") {
            return builder
          }
          return new Proxy(builder, {
            get(bTarget, bProp, bReceiver) {
              if (bProp === "insert") {
                return async () => ({
                  data: null,
                  error: {
                    code: "P0001",
                    message: "E2E forced specialized-profile failure",
                  },
                })
              }
              return Reflect.get(bTarget, bProp, bReceiver)
            },
          })
        }
      }
      return Reflect.get(target, prop, receiver)
    },
  }) as SupabaseClient
}
