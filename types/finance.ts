export type FeeType = 'Tuition' | 'Registration' | 'Examination' | 'Certificate' | 'Other'
/** UI labels. DB: active|inactive|archived */
export type FeeStructureStatus = 'Active' | 'Inactive' | 'Archived'
/**
 * UI labels for public.invoices.status.
 * DB: draft|unpaid|partially_paid|paid|overdue|cancelled
 * "Pending" is a legacy mock alias for Unpaid.
 */
export type InvoiceStatus =
  | 'Draft'
  | 'Unpaid'
  | 'Pending'
  | 'Partially Paid'
  | 'Paid'
  | 'Overdue'
  | 'Cancelled'
export type PaymentStatus = 'Pending' | 'Processing' | 'Successful' | 'Failed' | 'Cancelled'
export type PaymentMethod = 'Sahal' | 'Zaad' | 'EVC Plus'
export type PaymentProvider = 'Waafi'
export type CurrencyCode = 'USD'

/**
 * public.fee_structures — program-level fee definition.
 * No academic year / semester / fee_type / due_date columns in Cloud schema.
 */
export interface FeeStructure {
  id: string
  name: string
  /** programs.code for display/search */
  programId: string
  amount: number
  currency: CurrencyCode
  status: FeeStructureStatus
  /** programs.id (UUID FK) */
  programUuid?: string
  programName?: string
  description?: string
  createdAt?: string
  updatedAt?: string
  /** Mock/legacy only — not stored on fee_structures */
  feeType?: FeeType
  academicYearId?: string
  semesterId?: string
  dueDate?: string
}

/**
 * public.invoices — student bill against an enrollment.
 * balance is a generated column (amount - amount_paid); amount_paid is settlement-owned.
 */
export interface Invoice {
  id: string
  /** public.invoices.invoice_number */
  invoiceNumber: string
  /** student_profiles.student_number for display */
  studentId: string
  enrollmentId: string
  feeStructureId: string
  programId: string
  academicYearId: string
  semesterId: string
  description: string
  invoiceDate: string
  dueDate: string
  /** YYYY-MM-DD when present */
  dueDateIso?: string
  /** public.invoices.amount */
  amount: number
  amountPaid: number
  /** Generated in DB: amount - amount_paid */
  balance: number
  currency: CurrencyCode
  status: InvoiceStatus
  /** Alias of amount for existing student finance UI */
  total: number
  subtotal: number
  discount: number
  studentUserId?: string
  studentName?: string
  studentEmail?: string
  programUuid?: string
  programName?: string
  academicYearName?: string
  semesterName?: string
  feeStructureName?: string
  createdAt?: string
  updatedAt?: string
}

export interface Payment {
  id: string
  invoiceId: string
  /** student_profiles.student_number for display when resolved */
  studentId: string
  amount: number
  currency: CurrencyCode
  method: PaymentMethod
  /** Provider channel — schema currently allows waafi only. */
  provider: PaymentProvider
  /** public.payments.payment_reference */
  reference: string
  /** Demo / provider txn id when present */
  providerTransactionId: string
  merchantReference: string
  status: PaymentStatus
  createdAt: string
  completedAt: string
  studentUserId?: string
  studentName?: string
  invoiceNumber?: string
  settledAt?: string
  failureReason?: string
}

export interface Receipt {
  /** public.receipts.id (uuid) or mock REC-* display id */
  id: string
  /** public.receipts.receipt_number when loaded from Supabase */
  receiptNumber?: string
  paymentId: string
  invoiceId: string
  /** student_profiles.student_number for display when resolved */
  studentId: string
  amount: number
  currency: CurrencyCode
  method: PaymentMethod
  /**
   * Payment reference (joined from payments.payment_reference).
   * Prefer this over inventing provider transaction IDs.
   * Mock/demo rows may still use DEMO-TXN-* here.
   */
  transactionReference: string
  /** Display issue date */
  date: string
  status: 'Paid'
  studentUserId?: string
  studentName?: string
  invoiceNumber?: string
  paymentReference?: string
  issuedAt?: string
  /** Heuristic: payment reference matches ADMIN-PAY-* */
  adminConfirmed?: boolean
}

export interface StudentFinanceSummary {
  totalFees: number
  amountPaid: number
  outstanding: number
  nextDue: string
}
