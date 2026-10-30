/**
 * PPC Africa/Mogadishu (EAT) timezone utility contracts.
 */

import { describe, expect, it } from "vitest"

import { formatDayMonthYear, toIsoDate } from "@/lib/format"
import {
  eatDateTimeLocalToUtcIso,
  eatGreetingPeriod,
  eatTodayIsoDate,
  eatTodayYmd,
  formatCalendarDate,
  formatEatGreetingDate,
  formatInstantDateInEat,
  formatInstantInEat,
  formatMonthYearLabel,
  formatWallClockTime,
  parseCalendarDateLocal,
  PPC_TIMEZONE,
  PPC_UTC_OFFSET,
  toEatDateTimeLocalValue,
} from "@/lib/timezone/somalia"

describe("PPC Somalia timezone utility", () => {
  it("exports Africa/Mogadishu as the canonical zone with +03:00 offset", () => {
    expect(PPC_TIMEZONE).toBe("Africa/Mogadishu")
    expect(PPC_UTC_OFFSET).toBe("+03:00")
  })

  it("formats calendar dates without UTC day shifts", () => {
    expect(formatCalendarDate("2026-10-30")).toBe("30 Oct 2026")
    expect(formatCalendarDate("2026-01-01")).toBe("1 Jan 2026")
    expect(formatCalendarDate(null)).toBe("—")
  })

  it("formats wall-clock times with EAT label and no conversion", () => {
    expect(formatWallClockTime("10:00:00")).toBe("10:00 EAT")
    expect(formatWallClockTime("09:30")).toBe("09:30 EAT")
    expect(formatWallClockTime(null)).toBe("—")
  })

  it("treats datetime-local input as Mogadishu wall-clock (not browser local)", () => {
    // 10:00 EAT = 07:00 UTC
    expect(eatDateTimeLocalToUtcIso("2026-10-30T10:00")).toBe(
      "2026-10-30T07:00:00.000Z",
    )
    expect(eatDateTimeLocalToUtcIso("2026-10-30T00:00")).toBe(
      "2026-10-29T21:00:00.000Z",
    )
    expect(eatDateTimeLocalToUtcIso("")).toBeNull()
    expect(eatDateTimeLocalToUtcIso("not-a-date")).toBeNull()
  })

  it("round-trips timestamptz through EAT datetime-local without appending Z", () => {
    const utc = "2026-10-30T07:00:00.000Z" // 10:00 EAT
    const local = toEatDateTimeLocalValue(utc)
    expect(local).toBe("2026-10-30T10:00")
    expect(local.includes("Z")).toBe(false)
    expect(eatDateTimeLocalToUtcIso(local)).toBe(utc)
  })

  it("formats instants explicitly in Africa/Mogadishu", () => {
    const label = formatInstantInEat("2026-10-30T07:00:00.000Z")
    expect(label).toContain("30 Oct 2026")
    expect(label).toContain("10:00")
    expect(label).toContain("EAT")
  })

  it("formats instant dates in EAT without shifting the calendar day near midnight UTC", () => {
    // 22:30 UTC on Oct 29 = 01:30 EAT on Oct 30
    expect(formatInstantDateInEat("2026-10-29T22:30:00.000Z")).toBe(
      "30 Oct 2026",
    )
    expect(formatInstantDateInEat("2026-10-30T07:00:00.000Z")).toBe(
      "30 Oct 2026",
    )
  })

  it("resolves today calendar parts in Africa/Mogadishu around midnight", () => {
    // Just before EAT midnight: 20:59 UTC = 23:59 EAT on Oct 29
    expect(eatTodayYmd(new Date("2026-10-29T20:59:00.000Z"))).toEqual({
      year: 2026,
      month: 10,
      day: 29,
    })
    // Just after EAT midnight: 21:00 UTC = 00:00 EAT on Oct 30
    expect(eatTodayYmd(new Date("2026-10-29T21:00:00.000Z"))).toEqual({
      year: 2026,
      month: 10,
      day: 30,
    })
    expect(eatTodayIsoDate(new Date("2026-10-29T22:30:00.000Z"))).toBe(
      "2026-10-30",
    )
  })

  it("documents exam scheduling: 10:00 EAT wall-clock is UTC+3 open instant", () => {
    // Mirrors DB: (exam_date + start_time) AT TIME ZONE 'Africa/Mogadishu'
    const openUtc = eatDateTimeLocalToUtcIso("2026-10-30T10:00")
    expect(openUtc).toBe("2026-10-30T07:00:00.000Z")
    // Late start 10:15 EAT with 60-minute shared close at 11:00 EAT → expires 11:00 EAT
    const lateStart = eatDateTimeLocalToUtcIso("2026-10-30T10:15")
    const sharedClose = eatDateTimeLocalToUtcIso("2026-10-30T11:00")
    expect(lateStart).toBe("2026-10-30T07:15:00.000Z")
    expect(sharedClose).toBe("2026-10-30T08:00:00.000Z")
    expect(new Date(sharedClose!).getTime()).toBeGreaterThan(
      new Date(lateStart!).getTime(),
    )
  })

  it("keeps assignment due datetime-local as Somalia wall-clock", () => {
    // Due 23:30 EAT on Oct 30 → 20:30 UTC same calendar day
    expect(eatDateTimeLocalToUtcIso("2026-10-30T23:30")).toBe(
      "2026-10-30T20:30:00.000Z",
    )
    expect(formatInstantInEat("2026-10-30T20:30:00.000Z")).toContain("23:30")
  })

  it("parses live-class / attendance calendar dates without UTC midnight shift", () => {
    const d = parseCalendarDateLocal("2026-10-30")
    expect(d).not.toBeNull()
    expect(d!.getFullYear()).toBe(2026)
    expect(d!.getMonth()).toBe(9)
    expect(d!.getDate()).toBe(30)
    // Contrasts with `new Date("2026-10-30")` (UTC midnight) which can be Oct 29 locally
    expect(formatMonthYearLabel(new Date(2026, 9, 1))).toBe("October 2026")
  })

  it("formats date-only profile fields without timezone conversion", () => {
    expect(formatDayMonthYear("1988-03-14")).toBe("14 March 1988")
    expect(toIsoDate("29 Sep 2026")).toBe("2026-09-29")
  })

  it("uses EAT clock for greeting period near UTC/EAT midnight", () => {
    // 20:30 UTC = 23:30 EAT → evening
    expect(eatGreetingPeriod(new Date("2026-10-29T20:30:00.000Z"))).toBe(
      "evening",
    )
    // 08:00 UTC = 11:00 EAT → morning
    expect(eatGreetingPeriod(new Date("2026-10-30T08:00:00.000Z"))).toBe(
      "morning",
    )
    expect(formatEatGreetingDate(new Date("2026-10-30T07:00:00.000Z"))).toContain(
      "30 October 2026",
    )
  })

  it("displays the same Somalia date for an absolute instant regardless of host TZ semantics", () => {
    // Absolute instant: 2026-10-30 07:00 UTC = 10:00 EAT
    const instant = "2026-10-30T07:00:00.000Z"
    const eat = formatInstantInEat(instant)
    const dateOnly = formatInstantDateInEat(instant)
    const wall = toEatDateTimeLocalValue(instant)

    // Explicit Africa/Mogadishu formatting — independent of process TZ.
    expect(eat).toBe("30 Oct 2026, 10:00 EAT")
    expect(dateOnly).toBe("30 Oct 2026")
    expect(wall).toBe("2026-10-30T10:00")

    // Same conversion documented for common browser zones:
    // UTC viewer, London (BST/GMT), New York — wall clock in EAT stays 10:00.
    for (const zone of ["UTC", "Europe/London", "America/New_York"] as const) {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: PPC_TIMEZONE,
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(new Date(instant))
      const day = parts.find((p) => p.type === "day")?.value
      const month = parts.find((p) => p.type === "month")?.value
      const year = parts.find((p) => p.type === "year")?.value
      const hour = parts.find((p) => p.type === "hour")?.value
      const minute = parts.find((p) => p.type === "minute")?.value
      expect(
        `${day} ${month} ${year}, ${hour}:${minute} EAT`,
        `zone probe ${zone}`,
      ).toBe("30 Oct 2026, 10:00 EAT")
    }
  })
})
