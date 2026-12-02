/**
 * Server-only admin fee_structures reads.
 * Call only after requirePortal("admin") / verified admin session.
 * Never import from Client Components.
 *
 * public.fee_structures columns:
 *   id, program_id, name, description, amount, currency, status, created_at, updated_at
 * Statuses: active|inactive|archived
 */

import { createClient } from "@/lib/supabase/server"
import {
  EMPTY_FEE_FORM_OPTIONS,
  mapFeeStatus,
  mapFeeType,
  type FeeFormOptions,
} from "@/lib/admin/fee-shared"
import type { CurrencyCode, FeeStructure } from "@/types"

export type { FeeFormOptions }
export { EMPTY_FEE_FORM_OPTIONS, mapFeeStatus }

export type AdminFeesLoadResult =
  | { ok: true; fees: FeeStructure[] }
  | { ok: false; message: string }

export type AdminFeeLoadResult =
  | { ok: true; fee: FeeStructure }
  | { ok: false; notFound: true }
  | { ok: false; message: string }

export type AdminFeeFormOptionsResult =
  | { ok: true; options: FeeFormOptions }
  | { ok: false; message: string }

const FEE_SELECT = `
  id,
  program_id,
  name,
  description,
  amount,
  currency,
  status,
  fee_type,
  academic_year_id,
  semester_id,
  created_at,
  updated_at,
  academic_years ( name ),
  semesters ( name ),
  programs!inner (
    id,
    code,
    name
  )
`

function firstObj<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function mapCurrency(value: unknown): CurrencyCode {
  return String(value ?? "USD").toUpperCase() === "USD" ? "USD" : "USD"
}

export function mapFeeRow(row: Record<string, unknown>): FeeStructure | null {
  const id = String(row.id ?? "").trim()
  if (!id) return null

  const program = firstObj(
    row.programs as
      | { id?: string; code?: string; name?: string }
      | { id?: string; code?: string; name?: string }[]
      | null
      | undefined,
  )

  const programUuid = String(row.program_id ?? program?.id ?? "").trim()
  const programCode = String(program?.code ?? "").trim()
  const programName = String(program?.name ?? "").trim()

  const amountRaw = row.amount
  const amount =
    typeof amountRaw === "number"
      ? amountRaw
      : Number.parseFloat(String(amountRaw ?? "0"))

  return {
    id,
    name: String(row.name ?? "").trim() || "Untitled fee",
    programId: programCode || programUuid,
    programUuid,
    programName: programName || programCode || "—",
    description: row.description == null ? undefined : String(row.description),
    amount: Number.isFinite(amount) ? amount : 0,
    currency: mapCurrency(row.currency),
    status: mapFeeStatus(String(row.status ?? "active")),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    feeType: mapFeeType(String(row.fee_type ?? "tuition")),
    feeTypeCode: String(row.fee_type ?? "tuition"),
    academicYearId: row.academic_year_id ? String(row.academic_year_id) : undefined,
    semesterId: row.semester_id ? String(row.semester_id) : undefined,
    periodLabel: [
      firstObj(row.academic_years as { name?: string } | { name?: string }[] | null)?.name,
      firstObj(row.semesters as { name?: string } | { name?: string }[] | null)?.name,
    ]
      .filter(Boolean)
      .join(" · ") || "Any period",
  }
}

export async function listAdminFeeStructures(): Promise<AdminFeesLoadResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("fee_structures")
      .select(FEE_SELECT)
      .order("created_at", { ascending: false })

    if (error) {
      return {
        ok: false,
        message:
          "Fee structures could not be loaded. Confirm fee_structures grants are applied and you are signed in as an admin.",
      }
    }

    const fees = (data ?? [])
      .map((row) => mapFeeRow(row as Record<string, unknown>))
      .filter((row): row is FeeStructure => row !== null)

    return { ok: true, fees }
  } catch {
    return { ok: false, message: "Fee structures could not be loaded." }
  }
}

export async function getAdminFeeStructureById(
  feeId: string,
): Promise<AdminFeeLoadResult> {
  const id = feeId.trim()
  if (!id) return { ok: false, notFound: true }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("fee_structures")
      .select(FEE_SELECT)
      .eq("id", id)
      .maybeSingle()

    if (error) {
      return { ok: false, message: "Fee structure could not be loaded." }
    }
    if (!data) return { ok: false, notFound: true }

    const fee = mapFeeRow(data as Record<string, unknown>)
    if (!fee) return { ok: false, notFound: true }
    return { ok: true, fee }
  } catch {
    return { ok: false, message: "Fee structure could not be loaded." }
  }
}

export async function loadFeeFormOptions(): Promise<AdminFeeFormOptionsResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from("programs")
      .select("id, code, name, program_type, status")
      .order("code", { ascending: true })

    if (error) {
      return { ok: false, message: "Fee form options could not be loaded." }
    }

    const programs: FeeFormOptions["programs"] = (data ?? []).map((row) => {
      const type = String(
        (row as { program_type?: string }).program_type ?? "",
      )
      let label = "Bachelor"
      if (type === "diploma") label = "Diploma"
      if (type === "short_course") label = "Short Course"
      return {
        id: String((row as { id?: string }).id ?? ""),
        code: String((row as { code?: string }).code ?? ""),
        name: String((row as { name?: string }).name ?? ""),
        type: label,
      }
    }).filter((item) => item.id && item.code)

    const [{ data: years }, { data: semesters }] = await Promise.all([
      supabase.from("academic_years").select("id, name, start_date").order("start_date", { ascending: true }),
      supabase.from("semesters").select("id, name, academic_year_id, semester_number").order("semester_number", { ascending: true }),
    ])
    return {
      ok: true,
      options: {
        programs,
        academicYears: (years ?? []).map((y) => ({ id: String(y.id), name: String(y.name) })),
        semesters: (semesters ?? []).map((s) => ({
          id: String(s.id),
          name: String(s.name),
          academicYearId: String(s.academic_year_id),
        })),
      },
    }
  } catch {
    return { ok: false, message: "Fee form options could not be loaded." }
  }
}
