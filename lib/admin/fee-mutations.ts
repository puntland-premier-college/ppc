/**
 * Server-only admin fee_structures create/update (session client + RLS).
 * Never import from Client Components. Never use a privileged admin client here.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import { toDbCurrency, toDbFeeStatus, toDbFeeType } from "@/lib/admin/fee-shared"
import {
  authorizeAdminCaller,
  type SessionLoader,
} from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type FeeMutationCode =
  | "forbidden"
  | "validation"
  | "not_found"
  | "duplicate"
  | "db_error"
  | "privilege"

export type FeeMutationResult =
  | { ok: true; message: string; id: string }
  | { ok: false; code: FeeMutationCode; message: string }

export type FeeMutationDeps = {
  loadSession?: SessionLoader
  createSessionClient?: () => Promise<SupabaseClient>
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

function trimOrNull(value: string): string | null {
  const t = value.trim()
  return t.length === 0 ? null : t
}

async function resolveClient(
  deps: FeeMutationDeps,
): Promise<SupabaseClient> {
  if (deps.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function mapWriteError(error: {
  code?: string
  message?: string
}): FeeMutationResult {
  const pg = error.code ?? ""
  const msg = (error.message ?? "").toLowerCase()
  if (pg === "23505" || msg.includes("duplicate") || msg.includes("unique")) {
    return {
      ok: false,
      code: "duplicate",
      message: "A fee structure with these details already exists.",
    }
  }
  if (pg === "23514" || msg.includes("amount") || msg.includes("check constraint")) {
    return {
      ok: false,
      code: "validation",
      message: "Fee amount must be greater than zero.",
    }
  }
  if (pg === "23503" || msg.includes("foreign key") || msg.includes("violates")) {
    return {
      ok: false,
      code: "validation",
      message: "Selected program is invalid for this fee structure.",
    }
  }
  if (
    pg === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("privilege")
  ) {
    return {
      ok: false,
      code: "privilege",
      message:
        "Fee structure writes are not granted for this environment yet. Apply the fee_structures admin RLS and grants migration, then retry.",
    }
  }
  return {
    ok: false,
    code: "db_error",
    message: "The fee structure could not be saved. Please try again.",
  }
}

type ParsedFeeFields =
  | {
      ok: true
      fields: {
        programId: string
        name: string
        description: string | null
        amount: number
        currency: "USD"
        status: "active" | "inactive" | "archived"
        feeType: string
        academicYearId: string | null
        semesterId: string | null
      }
    }
  | { ok: false; result: FeeMutationResult }

function parseFeeFields(formData: FormData): ParsedFeeFields {
  const programId = str(formData, "programId").trim()
  const name = str(formData, "name").trim()
  const description = trimOrNull(str(formData, "description"))
  const amountRaw = str(formData, "amount").trim()
  const currency = toDbCurrency(str(formData, "currency") || "USD")
  const status = toDbFeeStatus(str(formData, "status") || "Active")
  const feeType = toDbFeeType(str(formData, "feeType") || "tuition")
  const academicYearId = str(formData, "academicYearId").trim() || null
  const semesterId = str(formData, "semesterId").trim() || null

  if (!feeType) {
    return { ok: false, result: { ok: false, code: "validation", message: "Choose a fee type." } }
  }
  if (semesterId && !academicYearId) {
    return { ok: false, result: { ok: false, code: "validation", message: "Choose the academic year for this semester." } }
  }

  if (!programId) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Program is required.",
      },
    }
  }
  if (!name) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Fee name is required.",
      },
    }
  }
  if (name.length > 200) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Fee name must be 200 characters or fewer.",
      },
    }
  }

  const amount = Number.parseFloat(amountRaw)
  if (!amountRaw || !Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Amount must be a number greater than zero.",
      },
    }
  }
  const decimalPart = amountRaw.includes(".") ? amountRaw.split(".")[1] ?? "" : ""
  if (decimalPart.length > 2) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Amount may have at most two decimal places.",
      },
    }
  }

  if (!currency) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Currency must be USD.",
      },
    }
  }
  if (!status) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "validation",
        message: "Status must be Active, Inactive, or Archived.",
      },
    }
  }

  return {
    ok: true,
    fields: {
      programId,
      name,
      description,
      amount,
      currency,
      status,
      feeType,
      academicYearId,
      semesterId,
    },
  }
}

/** A fee tied to a semester must use a semester of the chosen academic year. */
async function assertSemesterInYear(
  supabase: SupabaseClient,
  academicYearId: string | null,
  semesterId: string | null,
): Promise<FeeMutationResult | null> {
  if (!semesterId) return null
  const { data } = await supabase.from("semesters").select("academic_year_id").eq("id", semesterId).maybeSingle()
  if (!data || String((data as { academic_year_id?: string }).academic_year_id) !== academicYearId) {
    return { ok: false, code: "validation", message: "The semester does not belong to the chosen academic year." }
  }
  return null
}

async function assertProgramExists(
  supabase: SupabaseClient,
  programId: string,
): Promise<FeeMutationResult | null> {
  const { data, error } = await supabase
    .from("programs")
    .select("id")
    .eq("id", programId)
    .maybeSingle()

  if (error) return mapWriteError(error)
  if (!data) {
    return {
      ok: false,
      code: "validation",
      message: "Selected program was not found.",
    }
  }
  return null
}

export async function runCreateFeeStructure(
  formData: FormData,
  deps: FeeMutationDeps = {},
): Promise<FeeMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const parsed = parseFeeFields(formData)
  if (!parsed.ok) return parsed.result

  try {
    const supabase = await resolveClient(deps)
    const programError = await assertProgramExists(
      supabase,
      parsed.fields.programId,
    )
    if (programError) return programError
    const periodError = await assertSemesterInYear(supabase, parsed.fields.academicYearId, parsed.fields.semesterId)
    if (periodError) return periodError

    const { data, error } = await supabase
      .from("fee_structures")
      .insert({
        program_id: parsed.fields.programId,
        name: parsed.fields.name,
        description: parsed.fields.description,
        amount: parsed.fields.amount,
        currency: parsed.fields.currency,
        status: parsed.fields.status,
        fee_type: parsed.fields.feeType,
        academic_year_id: parsed.fields.academicYearId,
        semester_id: parsed.fields.semesterId,
      })
      .select("id")
      .maybeSingle()

    if (error) return mapWriteError(error)
    if (!data?.id) {
      return {
        ok: false,
        code: "db_error",
        message: "The fee structure could not be saved.",
      }
    }

    return {
      ok: true,
      id: data.id as string,
      message: "Fee structure created successfully.",
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The fee structure could not be saved.",
    }
  }
}

export async function runUpdateFeeStructure(
  formData: FormData,
  deps: FeeMutationDeps = {},
): Promise<FeeMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  if (!id) {
    return {
      ok: false,
      code: "validation",
      message: "Fee structure id is required.",
    }
  }

  const parsed = parseFeeFields(formData)
  if (!parsed.ok) return parsed.result

  try {
    const supabase = await resolveClient(deps)
    const { data: existing, error: lookupError } = await supabase
      .from("fee_structures")
      .select("id")
      .eq("id", id)
      .maybeSingle()

    if (lookupError) return mapWriteError(lookupError)
    if (!existing) {
      return { ok: false, code: "not_found", message: "Fee structure not found." }
    }

    const programError = await assertProgramExists(
      supabase,
      parsed.fields.programId,
    )
    if (programError) return programError
    const periodError = await assertSemesterInYear(supabase, parsed.fields.academicYearId, parsed.fields.semesterId)
    if (periodError) return periodError

    const { error, count } = await supabase
      .from("fee_structures")
      .update(
        {
          program_id: parsed.fields.programId,
          name: parsed.fields.name,
          description: parsed.fields.description,
          amount: parsed.fields.amount,
          currency: parsed.fields.currency,
          status: parsed.fields.status,
          fee_type: parsed.fields.feeType,
          academic_year_id: parsed.fields.academicYearId,
          semester_id: parsed.fields.semesterId,
        },
        { count: "exact" },
      )
      .eq("id", id)

    if (error) return mapWriteError(error)
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Fee structure not found." }
    }

    return {
      ok: true,
      id,
      message: "Fee structure updated successfully.",
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The fee structure could not be saved.",
    }
  }
}

/** Activate / deactivate / archive convenience transitions. */
export async function runSetFeeStructureStatus(
  formData: FormData,
  deps: FeeMutationDeps = {},
): Promise<FeeMutationResult> {
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "finance", level: "manage" })
  if (!authz.ok) {
    return { ok: false, code: "forbidden", message: authz.message }
  }

  const id = str(formData, "id").trim()
  const status = toDbFeeStatus(str(formData, "status"))
  if (!id) {
    return {
      ok: false,
      code: "validation",
      message: "Fee structure id is required.",
    }
  }
  if (!status) {
    return {
      ok: false,
      code: "validation",
      message: "Status must be Active, Inactive, or Archived.",
    }
  }

  try {
    const supabase = await resolveClient(deps)
    const { error, count } = await supabase
      .from("fee_structures")
      .update({ status }, { count: "exact" })
      .eq("id", id)

    if (error) return mapWriteError(error)
    if (count === 0) {
      return { ok: false, code: "not_found", message: "Fee structure not found." }
    }

    return {
      ok: true,
      id,
      message: `Fee structure marked as ${status}.`,
    }
  } catch {
    return {
      ok: false,
      code: "db_error",
      message: "The fee structure status could not be updated.",
    }
  }
}
