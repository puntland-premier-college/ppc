import { describe, expect, it } from "vitest"

import { columnAxisTop } from "@/components/reports/charts"

describe("column chart axis", () => {
  it("never repeats an axis label and keeps the middle a whole number", () => {
    for (const totals of [[], [0], [1], [1, 0], [2], [3], [7.4], [10], [125]]) {
      const top = columnAxisTop(totals)
      const ticks = [top, top / 2, 0]
      expect(new Set(ticks).size).toBe(3)
      expect(Number.isInteger(top / 2)).toBe(true)
      expect(top).toBeGreaterThanOrEqual(Math.max(0, ...totals))
    }
  })

  it("rounds the top up to an even number", () => {
    expect(columnAxisTop([1])).toBe(2)
    expect(columnAxisTop([3])).toBe(4)
    expect(columnAxisTop([10])).toBe(10)
    expect(columnAxisTop([7.4])).toBe(8)
  })
})
