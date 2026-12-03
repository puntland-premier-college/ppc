import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")

describe("admin overview wiring", () => {
  it("loads overview from server helper and never imports mock dashboard seed data", () => {
    const page = readFileSync(join(ROOT, "app/admin/page.tsx"), "utf8")
    const dashboard = readFileSync(
      join(ROOT, "components/admin/home/admin-home.tsx"),
      "utf8",
    )
    const overview = readFileSync(join(ROOT, "lib/admin/home.ts"), "utf8")

    expect(page).toMatch(/loadAdminHome/)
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
    expect(overview).toMatch(/certificates/)
  })
})
