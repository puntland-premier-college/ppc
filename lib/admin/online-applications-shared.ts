/** Online applications: labels and types shared by server code and client components. */

type Row = Record<string, unknown>

export const APPLICATION_FILTERS = ["new", "review", "registration", "registered", "rejected", "all"] as const
export type ApplicationFilter = (typeof APPLICATION_FILTERS)[number]

export const APPLICATION_STATUSES: Record<ApplicationFilter, string[]> = {
  new: ["submitted"],
  review: ["under_review"],
  registration: ["draft"],
  registered: ["registered"],
  rejected: ["rejected"],
  all: ["submitted", "under_review", "draft", "registered", "rejected"],
}

export const APPLICATION_STATUS_LABEL: Record<string, string> = {
  submitted: "New",
  under_review: "Under review",
  draft: "Registration started",
  registered: "Registered",
  rejected: "Rejected",
}

export type ApplicationListItem = {
  id: string
  reference: string
  name: string
  email: string
  phone: string
  programCode: string
  programName: string
  admissionType: string
  status: string
  submittedAt: string
}

export type ApplicationDetail = ApplicationListItem & {
  record: Row
  facultyName: string
  departmentName: string
  reviewNote: string
  reviewedAt: string
  reviewedBy: string
  studentNumber: string | null
  documents: Array<{ id: string; type: string; fileName: string; mimeType: string; size: number; url: string | null }>
}

