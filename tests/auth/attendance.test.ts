import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"

import { runSaveRegister, runSaveSession } from "@/lib/attendance/mutations"
import { attendancePercent, attendanceStanding, formatSessionTime, isSessionDue, statusLabel } from "@/lib/attendance/shared"
import { parsePermissions } from "@/lib/admin/permissions"
import type { PortalSession } from "@/lib/auth/access"

const SESSION = "33333333-3333-4333-8333-333333333333"
const OFFERING = "44444444-4444-4444-8444-444444444444"
const STUDENT = "55555555-5555-4555-8555-555555555555"

function session(roles: PortalSession["roles"], perms?: Record<string, string>): PortalSession {
  return {
    userId: "u1",
    email: "u@ppc.test",
    roles,
    displayName: "U",
    initials: "U",
    mustChangePassword: false,
    ...(perms ? { adminPermissions: parsePermissions(perms) } : {}),
  }
}
type Call = { name: string; args: unknown }
function rpcClient(calls: Call[], error: { code?: string; message?: string } | null = null) {
  return async () =>
    ({
      rpc(name: string, args: unknown) {
        calls.push({ name, args })
        return Promise.resolve({ data: error ? null : SESSION, error })
      },
    }) as unknown as SupabaseClient
}
const fd = (o: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}
const instructor = { loadSession: async () => session(["instructor"]) }

describe("attendance rules", () => {
  it("counts late as present and leaves excused out", () => {
    expect(attendancePercent({ present: 6, late: 2, absent: 2 })).toBe(80)
    expect(attendancePercent({ present: 0, late: 0, absent: 0 })).toBeNull()
    expect(attendancePercent({ present: 2, late: 0, absent: 1 })).toBe(66.7)
  })

  it("flags below 75% and nothing when there is nothing to count", () => {
    expect(attendanceStanding(74.9)).toBe("low")
    expect(attendanceStanding(75)).toBe("good")
    expect(attendanceStanding(null)).toBe("none")
  })

  it("formats times and knows when a session is due", () => {
    expect(formatSessionTime("08:00:00", "10:00:00")).toBe("08:00–10:00")
    expect(formatSessionTime(null, null)).toBe("")
    expect(isSessionDue("2026-12-03", "2026-12-03")).toBe(true)
    expect(isSessionDue("2026-12-04", "2026-12-03")).toBe(false)
    expect(statusLabel(null)).toBe("Not marked")
  })
})

describe("attendance actions", () => {
  it("lets students and view-only admins change nothing", async () => {
    const calls: Call[] = []
    const asStudent = await runSaveSession(fd({ offeringId: OFFERING, date: "2026-12-03" }), {
      loadSession: async () => session(["student"]),
      createSessionClient: rpcClient(calls),
    })
    const asViewer = await runSaveSession(fd({ offeringId: OFFERING, date: "2026-12-03" }), {
      loadSession: async () => session(["admin"], { courses: "view", students: "view" }),
      createSessionClient: rpcClient(calls),
    })
    expect(asStudent.ok).toBe(false)
    expect(asViewer.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("validates the session form before saving", async () => {
    const calls: Call[] = []
    const deps = { ...instructor, createSessionClient: rpcClient(calls) }
    expect((await runSaveSession(fd({ offeringId: OFFERING, date: "03/12/2026" }), deps)).ok).toBe(false)
    expect((await runSaveSession(fd({ offeringId: OFFERING, date: "2026-12-03", startTime: "10:00", endTime: "09:00" }), deps)).ok).toBe(false)
    expect((await runSaveSession(fd({ offeringId: OFFERING, date: "2026-12-03", mode: "radio" }), deps)).ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("saves a session through the RPC", async () => {
    const calls: Call[] = []
    const r = await runSaveSession(fd({ offeringId: OFFERING, date: "2026-12-03", startTime: "08:00", endTime: "10:00", topic: "Hardware" }), {
      ...instructor,
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(true)
    expect(calls[0]?.name).toBe("save_class_session")
    expect(calls[0]?.args).toMatchObject({ p_offering_id: OFFERING, p_session_date: "2026-12-03", p_mode: "in_person", p_topic: "Hardware" })
  })

  it("rejects an unknown status in the register", async () => {
    const calls: Call[] = []
    const r = await runSaveRegister(fd({ sessionId: SESSION, records: JSON.stringify([{ studentId: STUDENT, status: "sleeping" }]) }), {
      ...instructor,
      createSessionClient: rpcClient(calls),
    })
    expect(r.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("saves the register and passes database rule messages through", async () => {
    const calls: Call[] = []
    const ok = await runSaveRegister(
      fd({ sessionId: SESSION, records: JSON.stringify([{ studentId: STUDENT, status: "late", note: "Bus" }]) }),
      { ...instructor, createSessionClient: rpcClient(calls) },
    )
    expect(ok.ok).toBe(true)
    expect(calls[0]).toEqual({
      name: "save_session_attendance",
      args: { p_session_id: SESSION, p_records: [{ studentId: STUDENT, status: "late", note: "Bus" }] },
    })
    const future = await runSaveRegister(fd({ sessionId: SESSION, records: JSON.stringify([{ studentId: STUDENT, status: "present" }]) }), {
      ...instructor,
      createSessionClient: rpcClient([], { code: "P0001", message: "You can take attendance on the day of the class or later." }),
    })
    expect(!future.ok && future.message).toMatch(/on the day of the class/)
  })
})
