import { redirect } from "next/navigation"

/**
 * The standalone Enrollments page was removed: registration creates the first
 * enrollment, and status changes / semester moves live on each student's page.
 * Kept as a redirect so old links and bookmarks still land somewhere useful.
 */
export default function Page() {
  redirect("/admin/students")
}
