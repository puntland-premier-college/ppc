import type { Payment } from '@/types'

export const payments: Payment[] = [
  {
    id: 'PAY-2026-001',
    invoiceId: 'INV-2026-001',
    studentId: 'PPC-2026-148',
    amount: 100,
    currency: 'USD',
    method: 'EVC Plus',
    provider: 'Waafi',
    reference: 'DEMO-PAY-001',
    providerTransactionId: 'DEMO-TXN-001',
    merchantReference: 'DEMO-MRC-001',
    status: 'Successful',
    createdAt: '02 Oct 2026',
    completedAt: '02 Oct 2026',
  },
  {
    id: 'PAY-2026-002',
    invoiceId: 'INV-2026-003',
    studentId: 'PPC-2026-148',
    amount: 50,
    currency: 'USD',
    method: 'Sahal',
    provider: 'Waafi',
    reference: 'DEMO-PAY-002',
    providerTransactionId: 'DEMO-TXN-002',
    merchantReference: 'DEMO-MRC-002',
    status: 'Successful',
    createdAt: '02 Sep 2026',
    completedAt: '02 Sep 2026',
  },
  {
    id: 'PAY-2026-003',
    invoiceId: 'INV-2026-004',
    studentId: 'PPC-2026-001',
    amount: 150,
    currency: 'USD',
    method: 'Zaad',
    provider: 'Waafi',
    reference: 'DEMO-PAY-003',
    providerTransactionId: 'DEMO-TXN-003',
    merchantReference: 'DEMO-MRC-003',
    status: 'Successful',
    createdAt: '20 Sep 2026',
    completedAt: '20 Sep 2026',
  },
  {
    id: 'PAY-2026-004',
    invoiceId: 'INV-2026-006',
    studentId: 'PPC-2026-052',
    amount: 150,
    currency: 'USD',
    method: 'EVC Plus',
    provider: 'Waafi',
    reference: 'DEMO-PAY-004',
    providerTransactionId: 'DEMO-TXN-004',
    merchantReference: 'DEMO-MRC-004',
    status: 'Successful',
    createdAt: '25 Sep 2026',
    completedAt: '25 Sep 2026',
  },
  {
    id: 'PAY-2026-005',
    invoiceId: 'INV-2026-005',
    studentId: 'PPC-2026-024',
    amount: 50,
    currency: 'USD',
    method: 'Sahal',
    provider: 'Waafi',
    reference: 'DEMO-PAY-005',
    providerTransactionId: 'DEMO-TXN-005',
    merchantReference: 'DEMO-MRC-005',
    status: 'Failed',
    createdAt: '28 Sep 2026',
    completedAt: '28 Sep 2026',
  },
  {
    id: 'PAY-2026-006',
    invoiceId: 'INV-2026-004',
    studentId: 'PPC-2026-001',
    amount: 50,
    currency: 'USD',
    method: 'EVC Plus',
    provider: 'Waafi',
    reference: 'DEMO-PAY-006',
    providerTransactionId: 'DEMO-TXN-006',
    merchantReference: 'DEMO-MRC-006',
    status: 'Pending',
    createdAt: '01 Oct 2026',
    completedAt: '',
  },
]

export function getPayment(id: string) {
  return payments.find((item) => item.id === id)
}

export function getPaymentsForInvoice(invoiceId: string) {
  return payments.filter((item) => item.invoiceId === invoiceId)
}

export function getPaymentsForStudent(studentId: string) {
  return payments.filter((item) => item.studentId === studentId)
}
