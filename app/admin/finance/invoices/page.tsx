import type { Metadata } from 'next'
import { Suspense } from 'react'

import { AdminInvoices } from '@/components/admin/finance/invoices'
import { AdminManagedListSkeleton } from '@/components/shared/skeletons'
import {
  EMPTY_INVOICE_FORM_OPTIONS,
  listAdminInvoices,
  loadInvoiceFormOptions,
} from '@/lib/admin/invoices'

export const metadata: Metadata = { title: 'Invoices' }

async function AdminInvoicesLoader() {
  const [invoicesResult, optionsResult] = await Promise.all([
    listAdminInvoices(),
    loadInvoiceFormOptions(),
  ])

  const options = optionsResult.ok
    ? optionsResult.options
    : EMPTY_INVOICE_FORM_OPTIONS

  if (!invoicesResult.ok) {
    return (
      <AdminInvoices
        invoices={[]}
        options={options}
        loadError={invoicesResult.message}
      />
    )
  }

  return <AdminInvoices invoices={invoicesResult.invoices} options={options} />
}

export default function Page() {
  return (
    <Suspense fallback={<AdminManagedListSkeleton kind="invoices" />}>
      <AdminInvoicesLoader />
    </Suspense>
  )
}
