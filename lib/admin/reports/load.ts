import { buildActivityReport, buildCensusReport } from "@/lib/admin/reports/build"
import { emptyFilterContext, readReportFilterContext } from "@/lib/admin/reports/context"
import { emptyReportFilters, parseReportFilters } from "@/lib/admin/reports/filters"
import { createReportsReader } from "@/lib/admin/reports/reader"
import type {
  ActivityReport,
  CensusReport,
  ReportFilterContext,
  ReportFilters,
  ReportParamSource,
  ReportsReader,
} from "@/lib/admin/reports/types"
import { authorizeAdminCaller, type SessionLoader } from "@/lib/provisioning/authorize"
import { createClient } from "@/lib/supabase/server"

export type ReportPageResult<R> = {
  filters: ReportFilters
  context: ReportFilterContext
  report: R | null
  error: string | null
}

export type ReportLoadDeps = {
  loadSession?: SessionLoader
  createReader?: () => Promise<ReportsReader>
}

async function defaultReader(): Promise<ReportsReader> {
  return createReportsReader(await createClient())
}

async function loadReport<R>(
  params: ReportParamSource,
  build: (reader: ReportsReader, filters: ReportFilters, context: ReportFilterContext) => Promise<R | string>,
  deps: ReportLoadDeps,
): Promise<ReportPageResult<R>> {
  const empty = { filters: emptyReportFilters(), context: emptyFilterContext(), report: null }

  // The admin layout already gates the portal; this keeps report reads admin-only on their own.
  const authz = await authorizeAdminCaller(deps.loadSession, { section: "reports", level: "view" })
  if (!authz.ok) return { ...empty, error: authz.message }

  try {
    const reader = await (deps.createReader ?? defaultReader)()
    const context = await readReportFilterContext(reader)
    if (!context.ok) return { ...empty, error: context.message }

    const parsed = parseReportFilters(params)
    if (!parsed.ok) return { ...empty, context: context.context, error: parsed.message }

    const report = await build(reader, parsed.filters, context.context)
    if (typeof report === "string") {
      return { filters: parsed.filters, context: context.context, report: null, error: report }
    }
    return { filters: parsed.filters, context: context.context, report, error: null }
  } catch {
    return { ...empty, error: "The report could not be loaded. Please try again." }
  }
}

export function loadCensusReport(
  params: ReportParamSource,
  deps: ReportLoadDeps = {},
): Promise<ReportPageResult<CensusReport>> {
  return loadReport(
    params,
    async (reader, filters, context) => {
      const facts = await reader.fetchEnrollmentFacts(filters)
      if (!facts.ok) return facts.message
      return buildCensusReport(facts.rows, context.programs, filters)
    },
    deps,
  )
}

export function loadActivityReport(
  params: ReportParamSource,
  deps: ReportLoadDeps = {},
): Promise<ReportPageResult<ActivityReport>> {
  return loadReport(
    params,
    async (reader, filters) => {
      const facts = await reader.fetchEnrollmentFacts(filters)
      if (!facts.ok) return facts.message
      return buildActivityReport(facts.rows, filters)
    },
    deps,
  )
}
