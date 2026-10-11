import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminInvoiceDetails } from '@/components/admin/finance/invoices'
import { getInvoice, invoices } from '@/data/invoices'

type Props = { params: Promise<{ invoiceId: string }> }

export function generateStaticParams() {
  return invoices.map((item) => ({ invoiceId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { invoiceId } = await params
  const invoice = getInvoice(invoiceId)
  return { title: invoice ? invoice.id : 'Invoice' }
}

export default async function Page({ params }: Props) {
  const { invoiceId } = await params
  const invoice = getInvoice(invoiceId)
  if (!invoice) notFound()
  return <AdminInvoiceDetails invoice={invoice} />
}
