import Link from "next/link"

import {
  DeleteStaleDraftsButton,
  DraftRows,
  type DraftKind,
  type DraftView,
} from "@/components/admin/students/registration-drafts"
import { Notice } from "@/components/shared/notice"
import { PageHeader } from "@/components/shared/page-header"
import {
  DRAFT_SORT_LABELS,
  DRAFT_SORTS,
  STALE_DRAFT_DAYS,
} from "@/lib/admin/student-registration/draft-types"
import type { DraftListQuery, DraftPage } from "@/lib/admin/student-registration/drafts"

const COPY: Record<DraftKind, { listPath: string; newPath: string; eyebrow: string; back: string; newLabel: string; noun: string }> = {
  student: {
    listPath: "/admin/students",
    newPath: "/admin/students/new",
    eyebrow: "Student administration",
    back: "← Back to students",
    newLabel: "Register New Student",
    noun: "Admissions",
  },
  instructor: {
    listPath: "/admin/instructors",
    newPath: "/admin/instructors/new",
    eyebrow: "Instructor administration",
    back: "← Back to instructors",
    newLabel: "Register New Instructor",
    noun: "Instructor registrations",
  },
}

/** Full drafts page (search, sort, stale filter, paging) shared by students and instructors. */
export function DraftsPageView({
  kind,
  query,
  result,
}: {
  kind: DraftKind
  query: DraftListQuery
  result: ({ ok: true } & DraftPage<DraftView>) | { ok: false; message: string }
}) {
  const copy = COPY[kind]
  const path = `${copy.listPath}/drafts`
  const filtered = Boolean(query.search) || query.staleOnly

  /** Link to another page of results, keeping the current search, sort and filter. */
  const pageHref = (page: number) => {
    const params = new URLSearchParams()
    if (query.search) params.set("q", query.search)
    if (query.sort !== "updated_desc") params.set("sort", query.sort)
    if (query.staleOnly) params.set("stale", "1")
    if (page > 1) params.set("page", String(page))
    const qs = params.toString()
    return qs ? `${path}?${qs}` : path
  }

  return (
    <section className="dashboard-content admin-students-page registration-drafts-page">
      <Link className="back-course-link" href={copy.listPath}>
        {copy.back}
      </Link>
      <PageHeader
        className="admin-page-header"
        eyebrow={copy.eyebrow}
        title="Registration Drafts"
        description={`${copy.noun} saved as drafts but not registered yet. Drafts untouched for ${STALE_DRAFT_DAYS}+ days are marked stale; nothing is deleted automatically.`}
      >
        <Link className="button" href={copy.newPath}>
          {copy.newLabel}
        </Link>
      </PageHeader>

      {!result.ok ? <Notice tone="error">{result.message}</Notice> : null}

      {result.ok ? (
        <>
          <form className="admin-student-filters registration-drafts-filters" action={path} method="get">
            <input
              type="search"
              name="q"
              defaultValue={query.search}
              placeholder="Search name or email"
              aria-label="Search drafts"
            />
            <select name="sort" defaultValue={query.sort} aria-label="Sort drafts">
              {DRAFT_SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {DRAFT_SORT_LABELS[sort]}
                </option>
              ))}
            </select>
            <label className="registration-drafts-stale-toggle">
              <input type="checkbox" name="stale" value="1" defaultChecked={query.staleOnly} />
              Stale only ({result.staleCount})
            </label>
            <button className="button" type="submit">
              Apply
            </button>
            {filtered || query.sort !== "updated_desc" ? (
              <Link className="outline-button" href={path}>
                Clear
              </Link>
            ) : null}
          </form>

          <div className="registration-drafts-summary">
            <p>
              {filtered
                ? `${result.total} of ${result.allCount} draft${result.allCount === 1 ? "" : "s"} match`
                : `${result.allCount} draft${result.allCount === 1 ? "" : "s"}`}
              {result.pageCount > 1 ? ` · page ${result.page} of ${result.pageCount}` : ""}
            </p>
            <DeleteStaleDraftsButton count={result.staleCount} kind={kind} />
          </div>

          {result.drafts.length ? (
            <div className="registration-drafts">
              <DraftRows drafts={result.drafts} kind={kind} />
            </div>
          ) : (
            <div className="managed-student-empty">
              {result.allCount === 0 ? "There are no unfinished registrations." : "No drafts match these filters."}
            </div>
          )}

          {result.pageCount > 1 ? (
            <nav className="registration-drafts-pager" aria-label="Draft pages">
              {result.page > 1 ? (
                <Link className="outline-button" href={pageHref(result.page - 1)}>
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              <span>
                Page {result.page} of {result.pageCount}
              </span>
              {result.page < result.pageCount ? (
                <Link className="outline-button" href={pageHref(result.page + 1)}>
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
