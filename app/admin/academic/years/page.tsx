import { redirect } from "next/navigation"

/** Program-scoped years UI replaced by central Academic Years. */
export default function Page() {
  redirect("/admin/academics/academic-years")
}
