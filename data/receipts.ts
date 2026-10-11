import type { Receipt } from '@/types'

export const receipts: Receipt[] = [
  {
    id: 'REC-2026-001',
    paymentId: 'PAY-2026-001',
    invoiceId: 'INV-2026-001',
    studentId: 'PPC-2026-148',
    amount: 100,
    currency: 'USD',
    method: 'EVC Plus',
    transactionReference: 'DEMO-TXN-001',
    date: '02 Oct 2026',
    status: 'Paid',
  },
  {
    id: 'REC-2026-002',
    paymentId: 'PAY-2026-002',
    invoiceId: 'INV-2026-003',
    studentId: 'PPC-2026-148',
    amount: 50,
    currency: 'USD',
    method: 'Sahal',
    transactionReference: 'DEMO-TXN-002',
    date: '02 Sep 2026',
    status: 'Paid',
  },
  {
    id: 'REC-2026-003',
    paymentId: 'PAY-2026-003',
    invoiceId: 'INV-2026-004',
    studentId: 'PPC-2026-001',
    amount: 150,
    currency: 'USD',
    method: 'Zaad',
    transactionReference: 'DEMO-TXN-003',
    date: '20 Sep 2026',
    status: 'Paid',
  },
  {
    id: 'REC-2026-004',
    paymentId: 'PAY-2026-004',
    invoiceId: 'INV-2026-006',
    studentId: 'PPC-2026-052',
    amount: 150,
    currency: 'USD',
    method: 'EVC Plus',
    transactionReference: 'DEMO-TXN-004',
    date: '25 Sep 2026',
    status: 'Paid',
  },
]

export function getReceipt(id: string) {
  return receipts.find((item) => item.id === id)
}

export function getReceiptsForStudent(studentId: string) {
  return receipts.filter((item) => item.studentId === studentId)
}

export function getReceiptForPayment(paymentId: string) {
  return receipts.find((item) => item.paymentId === paymentId)
}
