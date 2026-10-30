import { PageHeader } from "@/components/shared/page-header"
import { CardContentSkeleton, Skeleton } from "@/components/shared/skeleton"

/** Content-area fallback while a portal route streams (sidebar stays from layout). */
export function PortalContentSkeleton({
  title = "Loading",
  description = "Fetching the latest records…",
}: {
  title?: string
  description?: string
}) {
  return (
    <section className="dashboard-content" aria-busy="true" aria-live="polite">
      <PageHeader
        className="admin-page-header"
        eyebrow="PPC"
        title={title}
        description={description}
      />
      <div className="ppc-skeleton-stat-grid" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="ppc-skeleton-stat">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
          </div>
        ))}
      </div>
      <ManagedTableSkeleton columns={6} rows={6} />
    </section>
  )
}

/**
 * Student lesson player loading shell — static chrome stays visible;
 * only outline + lesson body pulse.
 */
export function StudentLearnSkeleton({
  title = "Lesson",
  description = "Loading lesson…",
}: {
  title?: string
  description?: string
}) {
  return (
    <section
      className="dashboard-content slp student-learn-skeleton"
      aria-busy="true"
      aria-live="polite"
    >
      <nav className="slp-breadcrumb" aria-label="Breadcrumb">
        <span>Courses</span>
        <span aria-hidden>/</span>
        <span>{title}</span>
      </nav>
      <header className="slp-course-header">
        <div className="slp-course-header-main">
          <span className="slp-back">← Back to course</span>
          <p className="slp-course-code">Course</p>
          <h1>{title}</h1>
          <p className="slp-course-desc">{description}</p>
        </div>
      </header>
      <div className="slp-layout">
        <div className="slp-primary">
          <div className="slp-stage slp-stage-empty" aria-hidden="true">
            <div className="student-learn-skeleton-block" style={{ width: "100%" }}>
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
              <Skeleton className="ppc-skeleton-line" />
            </div>
          </div>
          <div className="slp-lesson-card">
            <div className="student-learn-skeleton-block">
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
              <Skeleton className="ppc-skeleton-line" />
              <Skeleton className="ppc-skeleton-line" />
            </div>
          </div>
        </div>
        <aside className="slp-rail" aria-hidden="true">
          <section className="slp-panel">
            <h3>Your Study Progress</h3>
            <div className="student-learn-skeleton-block" style={{ padding: 0 }}>
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
              <Skeleton className="ppc-skeleton-line" />
            </div>
          </section>
          <section className="slp-panel">
            <h3>Course Tools</h3>
            <div className="student-learn-skeleton-block" style={{ padding: 0 }}>
              <Skeleton className="ppc-skeleton-line" />
            </div>
          </section>
          <section className="slp-panel slp-overview-panel">
            <div className="slp-overview-head">
              <h3>Course Overview</h3>
            </div>
            <div className="student-learn-skeleton-block">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="ppc-skeleton-line" />
              ))}
            </div>
          </section>
        </aside>
      </div>
    </section>
  )
}

/** Student course hub loading shell — header chrome + outline panel pulse. */
export function StudentCourseLearnSkeleton({
  title = "Course",
  description = "Loading course content…",
}: {
  title?: string
  description?: string
}) {
  return (
    <section
      className="dashboard-content student-course-learning"
      aria-busy="true"
      aria-live="polite"
    >
      <header className="student-learn-top student-course-hub-top">
        <div className="student-learn-top-main">
          <span className="student-learn-back">← Back to Courses</span>
          <div className="student-learn-course-meta">
            <span className="student-learn-course-code">Course</span>
            <h1 className="student-learn-course-title">{title}</h1>
            <p className="student-course-hub-meta">{description}</p>
          </div>
        </div>
        <div className="student-learn-top-aside">
          <div className="student-learn-progress" aria-hidden="true">
            <div className="student-learn-progress-label">
              <span>Progress</span>
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            </div>
            <div className="student-learn-progress-track">
              <i style={{ width: "0%" }} />
            </div>
          </div>
        </div>
      </header>
      <div className="student-course-hub-panel">
        <div className="student-course-hub-panel-heading">
          <div className="eyebrow">Course structure</div>
          <h2>Modules & lessons</h2>
        </div>
        <div className="student-learn-skeleton-block" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="ppc-skeleton-line" />
          ))}
        </div>
      </div>
    </section>
  )
}

export function StatGridSkeleton({
  count = 4,
  className = "student-admin-stats",
}: {
  count?: number
  className?: string
}) {
  return (
    <div className={`${className} ppc-skeleton-stat-grid`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="ppc-skeleton-stat">
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
        </div>
      ))}
    </div>
  )
}

/** Table with real headers; only body rows are skeleton. */
export function ManagedTableSkeleton({
  columns,
  rows = 6,
  headers,
}: {
  columns?: number
  rows?: number
  headers?: string[]
}) {
  const cols = headers?.length ?? columns ?? 5
  const labels = headers ?? Array.from({ length: cols }, () => "")

  return (
    <div className="managed-student-table-wrap" aria-hidden="true">
      <table className="managed-student-table">
        <caption className="sr-only">Loading records</caption>
        <thead>
          <tr>
            {labels.map((label, i) => (
              <th key={i}>{label || <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }, (_, c) => (
                <td key={c}>
                  <Skeleton className="ppc-skeleton-line" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function AdminManagedListSkeleton({
  kind,
}: {
  kind:
    | "students"
    | "instructors"
    | "programs"
    | "courses"
    | "academic-years"
    | "semesters"
    | "enrollments"
    | "exams"
    | "fees"
    | "invoices"
    | "payments"
}) {
  if (kind === "payments") {
    const headers = [
      "Date",
      "Student",
      "Invoice",
      "Amount",
      "Method",
      "Provider",
      "Reference",
      "Status",
      "Actions",
    ]
    return (
      <section
        className="dashboard-content finance-admin-page"
        aria-busy="true"
        aria-live="polite"
      >
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Payments"
          description="Record office payments and review settled transactions against invoices."
        >
          <button type="button" className="button" disabled aria-disabled="true">
            + Record Payment
          </button>
        </PageHeader>
        <div className="enrollment-tabs finance-subnav" aria-hidden="true">
          {["Fee Structures", "Invoices", "Payments", "Receipts"].map((item) => (
            <button key={item} type="button" disabled>
              {item}
            </button>
          ))}
        </div>
        <StatGridSkeleton className="student-admin-stats" count={5} />
        <div className="admin-student-filters enrollment-filters">
          <label className="course-search">
            <span className="sr-only">Search payments</span>
            <input
              disabled
              placeholder="Search student, invoice, or reference"
              aria-label="Search payments"
            />
          </label>
          <select disabled aria-label="Filter by method" defaultValue="All methods">
            <option>All methods</option>
          </select>
          <select disabled aria-label="Filter by status" defaultValue="All">
            <option>All</option>
          </select>
          <button type="button" className="outline-button" disabled>
            Clear Filters
          </button>
        </div>
        <ManagedTableSkeleton headers={headers} rows={8} />
      </section>
    )
  }

  if (kind === "invoices") {
    const headers = [
      "Invoice",
      "Student",
      "Program",
      "Amount",
      "Paid",
      "Balance",
      "Due Date",
      "Status",
      "Actions",
    ]
    return (
      <section
        className="dashboard-content finance-admin-page"
        aria-busy="true"
        aria-live="polite"
      >
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Invoices"
          description="Manage student invoices and outstanding balances."
        >
          <button type="button" className="button" disabled aria-disabled="true">
            + New Invoice
          </button>
        </PageHeader>
        <div className="enrollment-tabs finance-subnav" aria-hidden="true">
          {["Fee Structures", "Invoices", "Payments", "Receipts"].map((item) => (
            <button key={item} type="button" disabled>
              {item}
            </button>
          ))}
        </div>
        <StatGridSkeleton className="student-admin-stats" />
        <div className="admin-student-filters enrollment-filters">
          <label className="course-search">
            <span className="sr-only">Search invoices</span>
            <input
              disabled
              placeholder="Search invoice, student, or program"
              aria-label="Search invoices"
            />
          </label>
          <select disabled aria-label="Filter by program" defaultValue="All Programs">
            <option>All Programs</option>
          </select>
          <select disabled aria-label="Filter by status" defaultValue="All">
            <option>All</option>
          </select>
          <button type="button" className="outline-button" disabled>
            Clear Filters
          </button>
        </div>
        <ManagedTableSkeleton headers={headers} rows={8} />
      </section>
    )
  }

  if (kind === "fees") {
    const headers = ["Fee", "Program", "Amount", "Currency", "Status", "Actions"]
    return (
      <section
        className="dashboard-content finance-admin-page"
        aria-busy="true"
        aria-live="polite"
      >
        <PageHeader
          className="admin-page-header"
          eyebrow="Finance administration"
          title="Fee Structures"
          description="Manage tuition and other fees for PPC programs."
        >
          <button type="button" className="button" disabled aria-disabled="true">
            + New Fee
          </button>
        </PageHeader>
        <div className="enrollment-tabs finance-subnav" aria-hidden="true">
          {["Fee Structures", "Invoices", "Payments", "Receipts"].map((item) => (
            <button key={item} type="button" disabled>
              {item}
            </button>
          ))}
        </div>
        <StatGridSkeleton className="student-admin-stats" />
        <div className="admin-student-filters">
          <label className="course-search">
            <span className="sr-only">Search fees</span>
            <input
              disabled
              placeholder="Search fee, program, or description"
              aria-label="Search fees"
            />
          </label>
          <select disabled aria-label="Filter by program" defaultValue="All Programs">
            <option>All Programs</option>
          </select>
          <select disabled aria-label="Filter by status" defaultValue="All">
            <option>All</option>
          </select>
          <button type="button" className="outline-button" disabled>
            Clear Filters
          </button>
        </div>
        <ManagedTableSkeleton headers={headers} rows={8} />
      </section>
    )
  }

  if (kind === "exams") {
    const headers = [
      "Exam",
      "Course",
      "Type",
      "Program",
      "Academic Year",
      "Semester",
      "Exam Date",
      "Duration",
      "Students",
      "Status",
      "Actions",
    ]
    return (
      <section
        className="dashboard-content exams-results-page"
        aria-busy="true"
        aria-live="polite"
      >
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Exams & Results"
          description="Manage exams, assessments, grades, and student academic results."
        >
          <button type="button" className="button" disabled aria-disabled="true">
            Create Exam
          </button>
        </PageHeader>
        <StatGridSkeleton className="student-admin-stats exam-stats" />
        <StatGridSkeleton className="student-admin-stats result-overview-stats" count={6} />
        <div className="enrollment-tabs" aria-hidden="true">
          {["All Exams", "Upcoming", "Ongoing", "Completed"].map((item) => (
            <button key={item} type="button" disabled>
              {item}
            </button>
          ))}
        </div>
        <div className="admin-student-filters exam-filters">
          <label className="course-search">
            <span className="sr-only">Search exams</span>
            <input
              disabled
              placeholder="Search exams, courses, or programs..."
              aria-label="Search exams"
            />
          </label>
          <select disabled aria-label="Filter by program" defaultValue="All Programs">
            <option>All Programs</option>
          </select>
          <select disabled aria-label="Filter by course" defaultValue="All Courses">
            <option>All Courses</option>
          </select>
          <select disabled aria-label="Filter by status" defaultValue="All">
            <option>All</option>
          </select>
          <button type="button" className="outline-button" disabled>
            Clear Filters
          </button>
        </div>
        <ManagedTableSkeleton headers={headers} rows={8} />
      </section>
    )
  }

  if (kind === "enrollments") {
    const headers = [
      "Student",
      "Student ID",
      "Program",
      "Academic Year",
      "Semester",
      "Enrollment Date",
      "Status",
      "Actions",
    ]
    return (
      <section
        className="dashboard-content enrollment-page"
        aria-busy="true"
        aria-live="polite"
      >
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Enrollment"
          description="Manage student applications, admissions, and program enrollment."
        >
          <button type="button" className="button" disabled aria-disabled="true">
            + New Enrollment
          </button>
        </PageHeader>
        <StatGridSkeleton className="student-admin-stats enrollment-stats" />
        <div className="enrollment-tabs" aria-hidden="true">
          {["All", "Applications", "Pending", "Active", "Completed", "Rejected"].map(
            (item) => (
              <button key={item} type="button" disabled>
                {item}
              </button>
            ),
          )}
        </div>
        <div className="admin-student-filters enrollment-filters">
          <label className="course-search">
            <span className="sr-only">Search enrollments</span>
            <input
              disabled
              placeholder="Search student, ID, enrollment ID, or email"
              aria-label="Search enrollments"
            />
          </label>
          <select disabled aria-label="Filter by program" defaultValue="All Programs">
            <option>All Programs</option>
          </select>
          <select disabled aria-label="Filter by academic year" defaultValue="All Years">
            <option>All Years</option>
          </select>
          <select disabled aria-label="Filter by semester" defaultValue="All Semesters">
            <option>All Semesters</option>
          </select>
          <select disabled aria-label="Filter by status" defaultValue="All">
            <option>All</option>
          </select>
          <button type="button" className="outline-button" disabled>
            Clear Filters
          </button>
        </div>
        <ManagedTableSkeleton headers={headers} rows={8} />
      </section>
    )
  }

  if (kind === "academic-years" || kind === "semesters") {
    const isYears = kind === "academic-years"
    const headers = isYears
      ? ["Academic Year", "Program", "Year Number", "Semesters", "Status", "Actions"]
      : ["Semester", "Academic Year", "Program", "Number", "Offerings", "Status", "Actions"]
    return (
      <section
        className="dashboard-content programs-management-page"
        aria-busy="true"
        aria-live="polite"
      >
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic management"
          title={isYears ? "Academic Years" : "Semesters"}
          description={
            isYears
              ? "Manage program academic years used for semester placement and course offerings."
              : "Manage semesters within academic years for course offering placement."
          }
        >
          <button type="button" className="button" disabled aria-disabled="true">
            {isYears ? "+ Create Academic Year" : "+ Create Semester"}
          </button>
        </PageHeader>
        <StatGridSkeleton />
        <div className="admin-student-filters">
          <label className="course-search">
            <span className="sr-only">{isYears ? "Search academic years" : "Search semesters"}</span>
            <input
              disabled
              placeholder={isYears ? "Search year name or program" : "Search semester, year, or program"}
              aria-label={isYears ? "Search academic years" : "Search semesters"}
            />
          </label>
          <select disabled aria-label="Filter by status" defaultValue="All">
            <option>All</option>
            <option>Active</option>
            <option>Draft</option>
            <option>Archived</option>
          </select>
          <button type="button" className="outline-button" disabled>
            Clear Filters
          </button>
        </div>
        <ManagedTableSkeleton headers={headers} rows={8} />
      </section>
    )
  }

  if (kind === "courses") {
    const courseHeaders = [
      "Course",
      "Course Code",
      "Program",
      "Semester",
      "Instructor",
      "Students",
      "Lessons",
      "Status",
      "Actions",
    ]
    return (
      <section
        className="dashboard-content courses-management-page"
        aria-busy="true"
        aria-live="polite"
      >
        <PageHeader
          className="admin-page-header"
          eyebrow="Course administration"
          title="Courses"
          description="Create and manage courses across PPC academic programs."
        >
          <button type="button" className="button" disabled aria-disabled="true">
            + Create Course
          </button>
        </PageHeader>
        <StatGridSkeleton className="student-admin-stats course-stats" />
        <div className="admin-student-filters">
          <label className="course-search">
            <span className="sr-only">Search courses</span>
            <input
              disabled
              placeholder="Search course name or code"
              aria-label="Search courses"
            />
          </label>
          <select disabled aria-label="Filter by program" defaultValue="All Programs">
            <option>All Programs</option>
          </select>
          <select disabled aria-label="Filter by department" defaultValue="All Departments">
            <option>All Departments</option>
          </select>
          <select disabled aria-label="Filter by status" defaultValue="All">
            <option>All</option>
            <option>Active</option>
            <option>Draft</option>
            <option>Archived</option>
          </select>
          <button type="button" className="outline-button" disabled>
            Clear Filters
          </button>
        </div>
        <ManagedTableSkeleton headers={courseHeaders} rows={8} />
      </section>
    )
  }

  if (kind === "programs") {
    const programHeaders = [
      "Program",
      "Code",
      "Type",
      "Department",
      "Duration",
      "Students",
      "Courses / Modules",
      "Status",
      "Actions",
    ]
    return (
      <section
        className="dashboard-content programs-management-page"
        aria-busy="true"
        aria-live="polite"
      >
        <PageHeader
          className="admin-page-header"
          eyebrow="Academic administration"
          title="Programs"
          description="Create and manage academic programs and their learning structure."
        >
          <button type="button" className="button" disabled aria-disabled="true">
            + Create Program
          </button>
        </PageHeader>
        <StatGridSkeleton className="student-admin-stats program-stats" />
        <div className="admin-student-filters">
          <label className="course-search">
            <span className="sr-only">Search programs</span>
            <input
              disabled
              placeholder="Search program name or code"
              aria-label="Search programs"
            />
          </label>
          <select disabled aria-label="Filter by program type" defaultValue="All">
            <option>All</option>
            <option>Bachelor Degree</option>
            <option>Diploma</option>
            <option>Short Course</option>
          </select>
          <select disabled aria-label="Filter by status" defaultValue="All">
            <option>All</option>
            <option>Active</option>
            <option>Draft</option>
            <option>Archived</option>
          </select>
          <button type="button" className="outline-button" disabled>
            Clear Filters
          </button>
        </div>
        <ManagedTableSkeleton headers={programHeaders} rows={8} />
      </section>
    )
  }

  const isStudents = kind === "students"
  const headers = isStudents
    ? ["Student", "Student ID", "Email", "Phone", "Registration Date", "Status", "Actions"]
    : ["Instructor", "Instructor ID", "Email", "Specialization", "City", "Status", "Actions"]

  return (
    <section
      className={`dashboard-content ${isStudents ? "admin-students-page" : "admin-instructors-page"}`}
      aria-busy="true"
      aria-live="polite"
    >
      <PageHeader
        className="admin-page-header"
        eyebrow={isStudents ? "Student administration" : "Faculty administration"}
        title={isStudents ? "Students" : "Instructors"}
        description={
          isStudents
            ? "Manage students, view enrollment information, and monitor student status."
            : "Manage instructors, teaching assignments, and instructor status."
        }
      >
        <button type="button" className="button" disabled aria-disabled="true">
          {isStudents ? "+ Add Student" : "+ Add Instructor"}
        </button>
      </PageHeader>
      <StatGridSkeleton />
      <div className="admin-student-filters" aria-hidden="true">
        <Skeleton className="ppc-skeleton-filter" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
      </div>
      <ManagedTableSkeleton headers={headers} rows={8} />
    </section>
  )
}

export function AdminProgramDetailSkeleton() {
  return (
    <section
      className="dashboard-content program-details-page"
      aria-busy="true"
      aria-live="polite"
    >
      <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md ppc-skeleton-back" />
      <header className="program-detail-hero">
        <div className="ppc-skeleton-detail-text">
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-xl" />
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md" />
        </div>
        <div className="ppc-skeleton-actions" aria-hidden="true">
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
        </div>
      </header>
      <StatGridSkeleton className="student-admin-stats program-enrollment-stats" />
      <div className="admin-panel ppc-skeleton-panel">
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
        <Skeleton className="ppc-skeleton-line" />
        <Skeleton className="ppc-skeleton-line" />
      </div>
    </section>
  )
}

export function AdminExamDetailSkeleton() {
  return (
    <section
      className="dashboard-content exam-details-page"
      aria-busy="true"
      aria-live="polite"
    >
      <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md ppc-skeleton-back" />
      <header className="admin-student-detail-header">
        <div className="ppc-skeleton-detail-text">
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-xl" />
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md" />
        </div>
        <div className="ppc-skeleton-actions" aria-hidden="true">
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
        </div>
      </header>
      <StatGridSkeleton className="student-admin-stats exam-detail-stats" count={5} />
      <div className="admin-panel ppc-skeleton-panel">
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
        <Skeleton className="ppc-skeleton-line" />
      </div>
    </section>
  )
}

export function AdminEnrollmentDetailSkeleton() {
  return (
    <section
      className="dashboard-content enrollment-details-page"
      aria-busy="true"
      aria-live="polite"
    >
      <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md ppc-skeleton-back" />
      <header className="admin-student-detail-header">
        <div className="admin-student-identity">
          <Skeleton className="ppc-skeleton-avatar" />
          <div className="ppc-skeleton-detail-text">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-xl" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md" />
          </div>
        </div>
        <div className="ppc-skeleton-actions" aria-hidden="true">
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
        </div>
      </header>
      <StatGridSkeleton className="student-admin-stats enrollment-detail-stats" />
      <div className="enrollment-detail-grid">
        <div>
          <div className="admin-panel ppc-skeleton-panel">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
            <div className="ppc-skeleton-dl">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i}>
                  <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
                  <Skeleton className="ppc-skeleton-line" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <aside>
          <div className="admin-panel ppc-skeleton-panel">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
            <Skeleton className="ppc-skeleton-line" />
          </div>
        </aside>
      </div>
    </section>
  )
}

export function AdminCourseDetailSkeleton() {
  return (
    <section
      className="dashboard-content course-admin-details"
      aria-busy="true"
      aria-live="polite"
    >
      <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md ppc-skeleton-back" />
      <header className="admin-student-detail-header">
        <div className="admin-student-identity">
          <Skeleton className="ppc-skeleton-avatar" />
          <div className="ppc-skeleton-detail-text">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-xl" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md" />
          </div>
        </div>
        <div className="ppc-skeleton-actions" aria-hidden="true">
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
        </div>
      </header>
      <StatGridSkeleton className="student-admin-stats course-detail-stats" />
      <div className="admin-panel ppc-skeleton-panel">
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
        <Skeleton className="ppc-skeleton-line" />
      </div>
    </section>
  )
}

export function AdminIdentityDetailSkeleton({
  kind,
}: {
  kind: "student" | "instructor"
}) {
  return (
    <section
      className={`dashboard-content ${kind === "student" ? "admin-student-details" : "admin-instructor-details"}`}
      aria-busy="true"
      aria-live="polite"
    >
      <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md ppc-skeleton-back" />
      <header className="admin-student-detail-header">
        <div className="admin-student-identity">
          <Skeleton className="ppc-skeleton-avatar" />
          <div className="ppc-skeleton-detail-text">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-xl" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md" />
          </div>
        </div>
        <div className="ppc-skeleton-actions" aria-hidden="true">
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
        </div>
      </header>
      <div className="admin-detail-grid">
        <div>
          <div className="admin-panel ppc-skeleton-panel">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
            <div className="ppc-skeleton-dl">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i}>
                  <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
                  <Skeleton className="ppc-skeleton-line" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <aside>
          <div className="admin-panel ppc-skeleton-panel">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
            <div className="ppc-skeleton-dl">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i}>
                  <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
                  <Skeleton className="ppc-skeleton-line" />
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </section>
  )
}

export function DashboardSkeleton() {
  return (
    <section className="dashboard-content" aria-busy="true" aria-live="polite">
      <div className="admin-welcome">
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-xl" />
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-md" />
      </div>
      <StatGridSkeleton className="student-admin-stats" count={4} />
      <div className="ppc-skeleton-dashboard-panels">
        <div className="admin-panel ppc-skeleton-panel">
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="ppc-skeleton-line" />
          ))}
        </div>
        <div className="admin-panel ppc-skeleton-panel">
          <Skeleton className="ppc-skeleton-line ppc-skeleton-line-lg" />
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="ppc-skeleton-line" />
          ))}
        </div>
      </div>
    </section>
  )
}

/** Live course-card grid slot only — section headings/links stay outside Suspense. */
export function InstructorCourseCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="instructor-course-grid" aria-busy="true" aria-live="polite">
      {Array.from({ length: count }, (_, i) => (
        <article className="instructor-course-card" key={i}>
          <div className="instructor-course-top navy" aria-hidden="true">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
          </div>
          <div className="instructor-course-body">
            <CardContentSkeleton lines={3} />
            <div className="instructor-course-meta" aria-hidden="true">
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            </div>
            <Skeleton className="ppc-skeleton-btn ppc-skeleton-course-action" />
          </div>
        </article>
      ))}
    </div>
  )
}

/** My Courses list page — managed-course-card grid slot only. */
export function InstructorManagedCourseCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="managed-course-grid" aria-busy="true" aria-live="polite">
      {Array.from({ length: count }, (_, i) => (
        <article className="managed-course-card" key={i}>
          <div className="managed-course-band navy" aria-hidden="true">
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
          </div>
          <div className="managed-course-body">
            <CardContentSkeleton lines={2} />
            <div className="managed-course-meta" aria-hidden="true">
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
            </div>
            <div className="managed-course-footer" aria-hidden="true">
              <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
              <Skeleton className="ppc-skeleton-btn" />
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
