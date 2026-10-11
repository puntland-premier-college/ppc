export type FeeType = 'Tuition' | 'Registration' | 'Examination' | 'Certificate' | 'Other'
export type FeeStructureStatus = 'Active' | 'Inactive' | 'Scheduled'
export type InvoiceStatus = 'Draft' | 'Pending' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Cancelled'
export type PaymentStatus = 'Pending' | 'Processing' | 'Successful' | 'Failed' | 'Cancelled'
export type PaymentMethod = 'Sahal' | 'Zaad' | 'EVC Plus'
export type PaymentProvider = 'Waafi'
export type CurrencyCode = 'USD'

export interface FeeStructure {
  id: string
  name: string
  feeType: FeeType
  programId: string
  academicYearId: string
  semesterId: string
  amount: number
  currency: CurrencyCode
  dueDate: string
  status: FeeStructureStatus
}

export interface Invoice {
  id: string
  studentId: string
  enrollmentId: string
  feeStructureId: string
  programId: string
  academicYearId: string
  semesterId: string
  description: string
  invoiceDate: string
  dueDate: string
  subtotal: number
  discount: number
  total: number
  amountPaid: number
  balance: number
  currency: CurrencyCode
  status: InvoiceStatus
}

export interface Payment {
  id: string
  invoiceId: string
  studentId: string
  amount: number
  currency: CurrencyCode
  method: PaymentMethod
  /** Future Waafi aggregation layer — not connected in this UI phase. */
  provider: PaymentProvider
  /** Demo-only reference. Not a live transaction ID. */
  reference: string
  /** Demo-only provider transaction id. */
  providerTransactionId: string
  merchantReference: string
  status: PaymentStatus
  createdAt: string
  completedAt: string
}

export interface Receipt {
  id: string
  paymentId: string
  invoiceId: string
  studentId: string
  amount: number
  currency: CurrencyCode
  method: PaymentMethod
  /** Demo-only reference. */
  transactionReference: string
  date: string
  status: 'Paid'
}

export interface StudentFinanceSummary {
  totalFees: number
  amountPaid: number
  outstanding: number
  nextDue: string
}
