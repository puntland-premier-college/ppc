import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

const ROOT = process.cwd()
// Static marketing content for the public website is the only allowed use of data/.
const ALLOWED = new Set(["@/data/programs", "@/data/public-programs"])

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

describe("no mock data in the product", () => {
  it("pages, components and server code only import allowed static content from data/", () => {
    const offenders: string[] = []
    for (const dir of ["app", "components", "lib"]) {
      for (const file of walk(join(ROOT, dir))) {
        const src = readFileSync(file, "utf8")
        for (const m of src.matchAll(/from ['"](@\/data\/[\w-]+)['"]/g)) {
          if (!ALLOWED.has(m[1])) offenders.push(`${file.slice(ROOT.length + 1)} → ${m[1]}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it("no screen tells users it is showing sample data", () => {
    const offenders: string[] = []
    for (const dir of ["app", "components"]) {
      for (const file of walk(join(ROOT, dir))) {
        const src = readFileSync(file, "utf8")
        if (/Sample — not live|sample data|not live database|mock-only|Mock\/demo/i.test(src)) {
          offenders.push(file.slice(ROOT.length + 1))
        }
      }
    }
    expect(offenders).toEqual([])
  })
})
