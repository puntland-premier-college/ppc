import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
  bucketEnrollmentMonths,
  buildMonthBuckets,
} from "@/lib/admin/overview"

const ROOT = join(__dirname, "../..")

describe("admin overview month buckets", () => {
  it("builds six UTC month keys ending at the given month", () => {
    const buckets = buildMonthBuckets(new Date("2026-10-16T12:00:00Z"), 6)
    expect(buckets).toHaveLength(6)
    expect(buckets[0].key).toBe("2026-05")
    expect(buckets[5].key).toBe("2026-10")
    expect(buckets[5].label).toMatch(/Oct/i)
  })

  it("buckets enrollment dates without inventing counts", () => {
    const buckets = buildMonthBuckets(new Date("2026-10-16T12:00:00Z"), 6)
    const months = bucketEnrollmentMonths(
      ["2026-10-01", "2026-10-15T10:00:00Z", "2026-08-20"],
      buckets,
    )
    expect(months.find((m) => m.key === "2026-10")?.count).toBe(2)
    expect(months.find((m) => m.key === "2026-08")?.count).toBe(1)
    expect(months.find((m) => m.key === "2026-05")?.count).toBe(0)
    expect(months.reduce((sum, m) => sum + m.count, 0)).toBe(3)
  })
})

describe("admin overview wiring", () => {
  it("loads overview from server helper and never imports mock dashboard seed data", () => {
    const page = readFileSync(join(ROOT, "app/admin/page.tsx"), "utf8")
    const dashboard = readFileSync(
      join(ROOT, "components/admin/dashboard.tsx"),
      "utf8",
    )
    const overview = readFileSync(join(ROOT, "lib/admin/overview.ts"), "utf8")

    expect(page).toMatch(/loadAdminOverview/)
    expect(page).toMatch(/force-dynamic/)
    expect(dashboard).not.toMatch(/from ['"]@\/data\/activity['"]/)
    expect(dashboard).not.toMatch(/from ['"]@\/data\/programs['"]/)
    expect(dashboard).not.toMatch(/from ['"]@\/data\/students['"]/)
    expect(dashboard).not.toMatch(/1,248/)
    expect(dashboard).not.toMatch(/seedReceipts/)
    expect(overview).toMatch(/from\("student_profiles"\)/)
    expect(overview).toMatch(/from\("enrollments"\)/)
    expect(overview).toMatch(/createClient/)
    expect(overview).not.toMatch(/SERVICE_ROLE/)
    expect(overview).toMatch(/activity log/i)
    expect(overview).toMatch(/certificates/)
  })
})
