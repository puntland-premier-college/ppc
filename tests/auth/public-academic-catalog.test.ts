import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

describe("public academic catalog for the college website", () => {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261204110000_public_academic_catalog.sql"), "utf8")

  it("is a read-only function for anonymous visitors, not table access", () => {
    expect(sql).toMatch(/grant execute on function public\.public_academic_catalog\(\) to anon/)
    expect(sql).not.toMatch(/grant\s+(select|insert|update|delete)[^;]*\bto\s+anon/i)
    expect(sql).toMatch(/stable\s+security definer/)
  })

  it("only publishes active catalog records", () => {
    expect(sql).toMatch(/f\.status = 'active'/)
    expect(sql).toMatch(/d\.status = 'active'/)
    expect(sql).toMatch(/p\.status = 'active'/)
    expect(sql).toMatch(/c\.status = 'active'/)
    expect(sql).not.toMatch(/public\.(student_profiles|instructor_profiles|profiles|invoices|payments|enrollments)\b/)
  })
})
