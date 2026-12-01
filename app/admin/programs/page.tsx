import { redirect } from "next/navigation"

/** Programs live under Academic Management. Keep this route as a stable redirect. */
export default function Page() {
  redirect("/admin/academics/programs")
}
