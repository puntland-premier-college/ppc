import type { Metadata } from 'next'

import { LandingPage } from '@/components/public/landing-page'

export const metadata: Metadata = {
  title: 'Puntland Premier College (PPC) | Build Your Future. Start Here.',
  description:
    "Puntland Premier College offers diploma programs, bachelor's degree programs and short courses, with a digital student learning portal.",
  openGraph: {
    title: 'Puntland Premier College (PPC)',
    description:
      "Diploma programs, bachelor's degrees and professional short courses.",
    type: 'website',
  },
  icons: {
    icon: '/images/landing/favicon.png',
  },
}

export default function Page() {
  return <LandingPage />
}
