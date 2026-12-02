import { redirect } from "next/navigation"

/** Old enrollment detail links: enrollments are managed from the student page now. */
export default function Page() {
  redirect("/admin/students")
}
