"use server"

import { revalidatePath } from "next/cache"

import {
  runDeleteSession,
  runSaveRegister,
  runSaveSession,
  runSetSessionCancelled,
  type AttendanceResult,
} from "@/lib/attendance/mutations"

function done(r: AttendanceResult): AttendanceResult {
  if (r.ok) revalidatePath("/", "layout")
  return r
}

export async function saveSession(fd: FormData) {
  return done(await runSaveSession(fd))
}
export async function setSessionCancelled(fd: FormData) {
  return done(await runSetSessionCancelled(fd))
}
export async function deleteSession(fd: FormData) {
  return done(await runDeleteSession(fd))
}
export async function saveRegister(fd: FormData) {
  return done(await runSaveRegister(fd))
}
