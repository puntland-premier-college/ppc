'use client'

import Link from 'next/link'

import { printReceiptElement, ReceiptPrintView } from '@/components/admin/finance/receipt-print-view'
import type { CollegeSettings } from '@/lib/settings/schema'
import type { Receipt } from '@/types'

export function StudentReceipt({ receipt, college }: { receipt: Receipt; college?: CollegeSettings }) {
  return (
    <section className="dashboard-content student-finance-page">
      <Link className="back-course-link no-print" href="/student/finance">
        ← Back to Fees &amp; Payments
      </Link>
      <div className="student-receipt-card">
        <ReceiptPrintView receipt={receipt} college={college} />
      </div>
      <div className="modal-actions no-print" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
        <button type="button" className="button" onClick={printReceiptElement}>
          Print receipt
        </button>
      </div>
    </section>
  )
}
