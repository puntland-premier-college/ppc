import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { AdminInvoiceDetails } from '@/components/admin/finance/invoices'
import { PortalContentSkeleton } from '@/components/shared/skeletons'
import {
  EMPTY_INVOICE_FORM_OPTIONS,
  getAdminInvoiceById,
  loadInvoiceFormOptions,
} from '@/lib/admin/invoices'

type Props = { params: Promise<{ invoiceId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { invoiceId } = await params
  const result = await getAdminInvoiceById(invoiceId)
  if (result.ok) {
    return { title: result.invoice.invoiceNumber }
  }
  return { title: 'Invoice' }
}

async function AdminInvoiceDetailLoader({ invoiceId }: { invoiceId: string }) {
  const [invoiceResult, optionsResult] = await Promise.all([
    getAdminInvoiceById(invoiceId),
    loadInvoiceFormOptions(),
  ])

  if (!invoiceResult.ok) {
    if ('notFound' in invoiceResult && invoiceResult.notFound) notFound()
    notFound()
  }

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_INVOICE_FORM_OPTIONS

  return (
    <AdminInvoiceDetails
      invoice={invoiceResult.invoice}
      payments={invoiceResult.payments}
      paymentsError={invoiceResult.paymentsError}
      options={options}
    />
  )
}

export default async function Page({ params }: Props) {
  const { invoiceId } = await params
  return (
    <Suspense
      fallback={
        <PortalContentSkeleton
          title="Invoice"
          description="Loading invoice details…"
        />
      }
    >
      <AdminInvoiceDetailLoader invoiceId={invoiceId} />
    </Suspense>
  )
}
