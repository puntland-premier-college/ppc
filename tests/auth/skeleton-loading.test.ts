import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(__dirname, "../..")

describe("granular skeleton loading", () => {
  it("provides shared skeleton primitives and composed fallbacks", () => {
    const primitive = readFileSync(
      join(ROOT, "components/shared/skeleton.tsx"),
      "utf8",
    )
    const composed = readFileSync(
      join(ROOT, "components/shared/skeletons.tsx"),
      "utf8",
    )
    expect(primitive).toMatch(/export function Skeleton/)
    expect(primitive).toMatch(/export function StatValueSkeleton/)
    expect(primitive).toMatch(/export function ListItemSkeleton/)
    expect(primitive).toMatch(/export function CardContentSkeleton/)
    expect(primitive).toMatch(/aria-hidden/)
    expect(composed).toMatch(/AdminManagedListSkeleton/)
    expect(composed).toMatch(/AdminIdentityDetailSkeleton/)
    expect(composed).toMatch(/PortalContentSkeleton/)
    expect(composed).toMatch(/ManagedTableSkeleton/)
    expect(composed).toMatch(/prefers-reduced-motion|aria-busy/)
  })

  it("keeps portal shells outside route loading fallbacks", () => {
    for (const portal of ["admin", "student", "instructor"] as const) {
      const loading = readFileSync(
        join(ROOT, `app/${portal}/loading.tsx`),
        "utf8",
      )
      const layout = readFileSync(
        join(ROOT, `app/${portal}/layout.tsx`),
        "utf8",
      )
      expect(layout).toMatch(/PortalShell/)
      expect(loading).toMatch(/PortalContentSkeleton|AdminManagedListSkeleton/)
      expect(loading).not.toMatch(/from ["']@\/components\/layout\/portal-shell["']/)
      expect(loading).not.toMatch(/createPrivilegedClient|SERVICE_ROLE/)
    }
  })

  it("wraps async admin identity pages in Suspense with list/detail skeletons", () => {
    const students = readFileSync(
      join(ROOT, "app/admin/students/page.tsx"),
      "utf8",
    )
    const instructors = readFileSync(
      join(ROOT, "app/admin/instructors/page.tsx"),
      "utf8",
    )
    const studentDetail = readFileSync(
      join(ROOT, "app/admin/students/[studentId]/page.tsx"),
      "utf8",
    )
    const instructorDetail = readFileSync(
      join(ROOT, "app/admin/instructors/[instructorId]/page.tsx"),
      "utf8",
    )

    for (const src of [students, instructors, studentDetail, instructorDetail]) {
      expect(src).toMatch(/Suspense/)
      expect(src).toMatch(/fallback=\{/)
    }
    expect(students).toMatch(/AdminManagedListSkeleton kind="students"/)
    expect(instructors).toMatch(/AdminManagedListSkeleton kind="instructors"/)
    expect(studentDetail).toMatch(/AdminIdentityDetailSkeleton kind="student"/)
    expect(instructorDetail).toMatch(
      /AdminIdentityDetailSkeleton kind="instructor"/,
    )
  })

  it("wraps admin programs pages in Suspense with programs skeletons", () => {
    const programsRedirect = readFileSync(
      join(ROOT, "app/admin/programs/page.tsx"),
      "utf8",
    )
    const programs = readFileSync(
      join(ROOT, "app/admin/academics/programs/page.tsx"),
      "utf8",
    )
    const programDetail = readFileSync(
      join(ROOT, "app/admin/academics/programs/[programCode]/page.tsx"),
      "utf8",
    )
    const composed = readFileSync(
      join(ROOT, "components/shared/skeletons.tsx"),
      "utf8",
    )

    expect(programsRedirect).toMatch(/redirect\(["']\/admin\/academics\/programs["']\)/)
    expect(programs).toMatch(/Suspense/)
    expect(programs).toMatch(/AdminManagedListSkeleton kind="programs"/)
    expect(programs).toMatch(/listAdminPrograms/)
    expect(programDetail).toMatch(/Suspense/)
    expect(programDetail).toMatch(/AdminProgramDetailSkeleton/)
    expect(programDetail).toMatch(/getAdminProgramByCode/)
    expect(composed).toMatch(/kind === "programs"/)
    expect(composed).toMatch(/AdminProgramDetailSkeleton/)
  })

  it("wraps admin academic management pages in Suspense with skeletons", () => {
    const yearsRedirect = readFileSync(
      join(ROOT, "app/admin/academic/years/page.tsx"),
      "utf8",
    )
    const globalYears = readFileSync(
      join(ROOT, "app/admin/academics/academic-years/page.tsx"),
      "utf8",
    )
    const semesters = readFileSync(
      join(ROOT, "app/admin/academics/semesters/page.tsx"),
      "utf8",
    )
    const composed = readFileSync(
      join(ROOT, "components/shared/skeletons.tsx"),
      "utf8",
    )
    expect(yearsRedirect).toMatch(/redirect\(["']\/admin\/academics\/academic-years["']\)/)
    expect(globalYears).toMatch(/Suspense/)
    expect(globalYears).toMatch(/listAdminGlobalAcademicYears/)
    expect(semesters).toMatch(/AdminManagedListSkeleton kind="semesters"/)
    expect(semesters).toMatch(/listAdminSemesters/)
    expect(composed).toMatch(/kind === "academic-years"/)
  })

  it("wraps admin courses pages in Suspense with courses skeletons", () => {
    const courses = readFileSync(
      join(ROOT, "app/admin/courses/page.tsx"),
      "utf8",
    )
    const courseDetail = readFileSync(
      join(ROOT, "app/admin/courses/[courseCode]/page.tsx"),
      "utf8",
    )
    const composed = readFileSync(
      join(ROOT, "components/shared/skeletons.tsx"),
      "utf8",
    )

    const allCourses = readFileSync(
      join(ROOT, "app/admin/courses/all/page.tsx"),
      "utf8",
    )
    const curriculum = readFileSync(
      join(ROOT, "app/admin/courses/programs/[programCode]/page.tsx"),
      "utf8",
    )

    expect(courses).toMatch(/Suspense/)
    expect(courses).toMatch(/AdminManagedListSkeleton kind="courses"/)
    expect(courses).toMatch(/listCurriculumPrograms/)
    expect(allCourses).toMatch(/Suspense/)
    expect(allCourses).toMatch(/listAdminCourses/)
    expect(curriculum).toMatch(/Suspense/)
    expect(curriculum).toMatch(/getProgramCurriculum/)
    expect(courseDetail).toMatch(/Suspense/)
    expect(courseDetail).toMatch(/AdminCourseDetailSkeleton/)
    expect(courseDetail).toMatch(/getAdminCourseByCode/)
    expect(composed).toMatch(/kind === "courses"/)
    expect(composed).toMatch(/AdminCourseDetailSkeleton/)
  })

  it("keeps admin overview Suspense fallback and instructor slot-level skeletons", () => {
    const admin = readFileSync(join(ROOT, "app/admin/page.tsx"), "utf8")
    const instructorPage = readFileSync(
      join(ROOT, "app/instructor/page.tsx"),
      "utf8",
    )
    const instructorCoursesPage = readFileSync(
      join(ROOT, "app/instructor/courses/page.tsx"),
      "utf8",
    )
    const instructorCoursesLoading = readFileSync(
      join(ROOT, "app/instructor/courses/loading.tsx"),
      "utf8",
    )
    const instructorDashboard = readFileSync(
      join(ROOT, "components/instructor/dashboard.tsx"),
      "utf8",
    )
    const instructorCoursesList = readFileSync(
      join(ROOT, "components/instructor/courses/courses-list.tsx"),
      "utf8",
    )
    const primitive = readFileSync(
      join(ROOT, "components/shared/skeleton.tsx"),
      "utf8",
    )
    const composed = readFileSync(
      join(ROOT, "components/shared/skeletons.tsx"),
      "utf8",
    )

    expect(admin).toMatch(/Suspense/)
    expect(admin).toMatch(/DashboardSkeleton/)
    expect(admin).toMatch(/loadAdminHome/)

    expect(instructorPage).toMatch(/InstructorDashboard/)
    expect(instructorPage).not.toMatch(/InstructorDashboardSkeleton/)
    expect(instructorPage).not.toMatch(/Suspense/)

    expect(instructorDashboard).toMatch(/Suspense/)
    expect(instructorDashboard).toMatch(/InstructorCourseCardsSkeleton/)
    expect(instructorDashboard).toMatch(/StatValueSkeleton/)
    expect(instructorDashboard).toMatch(/Teaching activity/)
    expect(instructorDashboard).toMatch(/Work to mark/)
    expect(instructorDashboard).toMatch(/Upcoming Classes/)
    expect(instructorDashboard).toMatch(/listInstructorMarkingQueue/)
    expect(instructorDashboard).not.toMatch(/Sample — not live/)
    expect(instructorDashboard).not.toMatch(/InstructorDashboardSkeleton/)

    expect(instructorCoursesPage).toMatch(/InstructorCoursesShell/)
    expect(instructorCoursesPage).toMatch(/Suspense/)
    expect(instructorCoursesPage).toMatch(/InstructorCoursesBodySkeleton/)
    expect(instructorCoursesPage).toMatch(/listInstructorCourses/)
    expect(instructorCoursesPage).not.toMatch(/Loading courses/)
    expect(instructorCoursesList).toMatch(/InstructorCoursesShell/)
    expect(instructorCoursesList).toMatch(/StatValueSkeleton/)
    expect(instructorCoursesList).toMatch(/InstructorManagedCourseCardsSkeleton/)
    expect(instructorCoursesLoading).toMatch(/Teaching activity/)
    expect(instructorCoursesLoading).toMatch(/My Courses/)
    expect(instructorCoursesLoading).toMatch(/StatValueSkeleton/)
    expect(instructorCoursesLoading).toMatch(/InstructorManagedCourseCardsSkeleton/)

    const instructorStudentsPage = readFileSync(
      join(ROOT, "app/instructor/students/page.tsx"),
      "utf8",
    )
    const instructorStudentsLoading = readFileSync(
      join(ROOT, "app/instructor/students/loading.tsx"),
      "utf8",
    )
    expect(instructorStudentsPage).toMatch(/InstructorStudentsShell/)
    expect(instructorStudentsPage).toMatch(/Suspense/)
    expect(instructorStudentsPage).toMatch(/InstructorStudentsBodySkeleton/)
    expect(instructorStudentsPage).toMatch(/listInstructorStudents/)
    expect(instructorStudentsLoading).toMatch(/Learner analytics/)
    expect(instructorStudentsLoading).toMatch(/StatValueSkeleton/)

    const instructorProfilePage = readFileSync(
      join(ROOT, "app/instructor/profile/page.tsx"),
      "utf8",
    )
    const instructorProfileLoading = readFileSync(
      join(ROOT, "app/instructor/profile/loading.tsx"),
      "utf8",
    )
    expect(instructorProfilePage).toMatch(/Suspense/)
    expect(instructorProfilePage).toMatch(/InstructorProfileSkeleton/)
    expect(instructorProfilePage).toMatch(/getInstructorPortalProfile/)
    expect(instructorProfileLoading).toMatch(/InstructorProfileSkeleton/)

    expect(primitive).toMatch(/export function StatValueSkeleton/)
    expect(primitive).toMatch(/export function ListItemSkeleton/)
    expect(primitive).toMatch(/export function CardContentSkeleton/)
    expect(composed).toMatch(/export function DashboardSkeleton/)
    expect(composed).toMatch(/export function InstructorCourseCardsSkeleton/)
    expect(composed).toMatch(/export function InstructorManagedCourseCardsSkeleton/)
    expect(composed).not.toMatch(/export function InstructorDashboardSkeleton/)
  })

  it("globals.css defines reduced-motion-safe skeleton styles", () => {
    const css = readFileSync(join(ROOT, "app/globals.css"), "utf8")
    expect(css).toMatch(/\.ppc-skeleton/)
    expect(css).toMatch(/prefers-reduced-motion/)
    expect(css).toMatch(/\.ppc-skeleton-stat-value/)
  })

  it("does not introduce service-role usage in skeleton modules", () => {
    function collect(dir: string, acc: string[] = []): string[] {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) collect(full, acc)
        else if (/\.(ts|tsx)$/.test(name)) acc.push(full)
      }
      return acc
    }

    for (const file of [
      join(ROOT, "components/shared/skeleton.tsx"),
      join(ROOT, "components/shared/skeletons.tsx"),
      ...collect(join(ROOT, "app/admin")).filter((f) => f.endsWith("loading.tsx")),
      join(ROOT, "app/student/loading.tsx"),
      join(ROOT, "app/instructor/loading.tsx"),
    ]) {
      const src = readFileSync(file, "utf8")
      expect(src, file).not.toMatch(/SERVICE_ROLE|createPrivilegedClient/)
    }
  })
})
