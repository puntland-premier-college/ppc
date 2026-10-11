import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminPaymentDetails } from '@/components/admin/finance/payments'
import { getPayment, payments } from '@/data/payments'

type Props = { params: Promise<{ paymentId: string }> }

export function generateStaticParams() {
  return payments.map((item) => ({ paymentId: item.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { paymentId } = await params
  const payment = getPayment(paymentId)
  return { title: payment ? payment.id : 'Payment' }
}

export default async function Page({ params }: Props) {
  const { paymentId } = await params
  const payment = getPayment(paymentId)
  if (!payment) notFound()
  return <AdminPaymentDetails payment={payment} />
}
