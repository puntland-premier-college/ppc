import type { Metadata } from 'next'

import { AdminInstructors } from '@/components/admin/instructors/instructors-list'
import { listAdminInstructors } from '@/lib/admin/identity'

export const metadata: Metadata = { title: 'Instructors' }

export default async function Page() {
  const result = await listAdminInstructors()
  if (!result.ok) {
    return <AdminInstructors instructors={[]} loadError={result.message} />
  }
  return <AdminInstructors instructors={result.instructors} />
}
