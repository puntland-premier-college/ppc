import type { Metadata } from 'next'

import { AdminPrograms } from '@/components/admin/programs/programs-list'

export const metadata: Metadata = { title: 'Programs' }

export default function Page() {
  return <AdminPrograms />
}
