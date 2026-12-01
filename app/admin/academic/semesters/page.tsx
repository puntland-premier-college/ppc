import { redirect } from "next/navigation"

/** Stable redirect: Semesters moved under Academic Management. */
export default function Page() {
  redirect("/admin/academics/semesters")
}
