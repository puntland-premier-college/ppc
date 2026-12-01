import type { ReportCategory, ReportDefinition } from "@/lib/admin/reports/types"

const ENROLLMENT_FILTERS = [
  "program",
  "academicYear",
  "semester",
  "status",
  "dateFrom",
  "dateTo",
] as const

export const REPORT_CATEGORIES: readonly ReportCategory[] = [
  {
    id: "students",
    title: "Students",
    description:
      "Program enrollment records from public.enrollments. Counts are enrollment rows, not student profiles.",
  },
  {
    id: "academic",
    title: "Academic",
    description: "Results, attendance, and academic progress. Not in this phase.",
  },
  {
    id: "admissions",
    title: "Admissions",
    description:
      "Not in this phase. A pending program enrollment is an enrollment status, not an admission application.",
  },
  {
    id: "finance",
    title: "Finance",
    description: "Invoices, payments, and receipts. Not in this phase.",
  },
  {
    id: "instructors",
    title: "Instructors",
    description: "Teaching assignments and instructor activity. Not in this phase.",
  },
  {
    id: "courses",
    title: "Courses & Learning",
    description:
      "Course offerings and course enrollments. Not in this phase, and not mixed into program enrollment counts.",
  },
]

export const REPORT_CATALOG: readonly ReportDefinition[] = [
  {
    id: "program-enrollment-census",
    title: "Program Enrollment Census",
    description:
      "Enrollment counts by academic program and status. Short courses stay distinct from programs that use academic years and semesters.",
    category: "students",
    availability: "available",
    href: "/admin/reports/program-enrollment-census",
    filters: ENROLLMENT_FILTERS,
    columns: [
      "Program",
      "Code",
      "Type",
      "Structure",
      "Pending",
      "Active",
      "Suspended",
      "Completed",
      "Withdrawn",
      "Rejected",
      "Total",
      "Share",
    ],
  },
  {
    id: "enrollment-activity",
    title: "Enrollment Activity by Month",
    description:
      "Program enrollment records grouped by the calendar month of enrollment_date.",
    category: "students",
    availability: "available",
    href: "/admin/reports/enrollment-activity",
    filters: ENROLLMENT_FILTERS,
    columns: [
      "Month",
      "Pending",
      "Active",
      "Suspended",
      "Completed",
      "Withdrawn",
      "Rejected",
      "Total",
    ],
  },
  {
    id: "academic-results",
    title: "Results summary",
    description: "Exam and assessment outcomes by program.",
    category: "academic",
    availability: "unavailable",
    filters: [],
    columns: [],
  },
  {
    id: "admissions-pipeline",
    title: "Application pipeline",
    description: "Admission applications are not stored as enrollment rows.",
    category: "admissions",
    availability: "unavailable",
    filters: [],
    columns: [],
  },
  {
    id: "finance-balances",
    title: "Invoice balances",
    description: "Outstanding and settled invoice totals.",
    category: "finance",
    availability: "unavailable",
    filters: [],
    columns: [],
  },
  {
    id: "instructor-load",
    title: "Teaching load",
    description: "Assigned offerings by instructor.",
    category: "instructors",
    availability: "unavailable",
    filters: [],
    columns: [],
  },
  {
    id: "course-enrollment",
    title: "Course enrollment",
    description: "Course offering seats. Separate from program enrollment.",
    category: "courses",
    availability: "unavailable",
    filters: [],
    columns: [],
  },
]

export function reportsForCategory(category: ReportCategory["id"]): ReportDefinition[] {
  return REPORT_CATALOG.filter((report) => report.category === category)
}
