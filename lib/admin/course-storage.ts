/**
 * Server-only course thumbnail helpers (ppc-storage / courses/*).
 * Session client + admin RLS storage policies. No service_role.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

import {
  assertCourseThumbnailPath,
  buildCourseThumbnailPath,
} from "@/lib/admin/course-storage-paths"
import { PPC_STORAGE_BUCKET } from "@/lib/assignments/storage-config"
import { createClient } from "@/lib/supabase/server"

const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
])

export type CourseStorageResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: "validation" | "storage_error"; message: string }

export type CourseStorageDeps = {
  createSessionClient?: () => Promise<SupabaseClient>
}

async function resolveClient(
  deps?: CourseStorageDeps,
): Promise<SupabaseClient> {
  if (deps?.createSessionClient) return deps.createSessionClient()
  return createClient()
}

function validateThumbnailFile(file: File): CourseStorageResult<File> {
  if (!(file instanceof File) || file.size <= 0) {
    return {
      ok: false,
      code: "validation",
      message: "Choose a thumbnail image to upload.",
    }
  }
  if (file.size > MAX_THUMBNAIL_BYTES) {
    return {
      ok: false,
      code: "validation",
      message: "Thumbnail must be 2 MB or smaller.",
    }
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return {
      ok: false,
      code: "validation",
      message: "Thumbnail must be a JPEG, PNG, WebP, or GIF image.",
    }
  }
  return { ok: true, data: file }
}

export async function uploadCourseThumbnail(
  courseId: string,
  file: File,
  deps: CourseStorageDeps = {},
): Promise<CourseStorageResult<{ storagePath: string }>> {
  const validated = validateThumbnailFile(file)
  if (!validated.ok) return validated

  let storagePath: string
  try {
    storagePath = buildCourseThumbnailPath(courseId, validated.data.name)
    assertCourseThumbnailPath(storagePath)
  } catch {
    return {
      ok: false,
      code: "validation",
      message: "Could not build a valid thumbnail path.",
    }
  }

  const supabase = await resolveClient(deps)
  const buffer = Buffer.from(await validated.data.arrayBuffer())
  const { error } = await supabase.storage
    .from(PPC_STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: validated.data.type,
      upsert: false,
    })

  if (error) {
    return {
      ok: false,
      code: "storage_error",
      message:
        "Thumbnail could not be uploaded. Confirm course thumbnail storage policies are applied.",
    }
  }

  return { ok: true, data: { storagePath } }
}

export async function createCourseThumbnailSignedUrl(
  storagePath: string | null | undefined,
  deps: CourseStorageDeps = {},
  expiresInSeconds = 3600,
): Promise<string | null> {
  const path = storagePath?.trim()
  if (!path) return null
  try {
    assertCourseThumbnailPath(path)
  } catch {
    return null
  }
  const supabase = await resolveClient(deps)
  const { data, error } = await supabase.storage
    .from(PPC_STORAGE_BUCKET)
    .createSignedUrl(path, expiresInSeconds)
  if (error || !data?.signedUrl) return null
  return data.signedUrl
}
