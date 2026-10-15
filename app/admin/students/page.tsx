import type { Metadata } from 'next'

import { AdminStudents } from '@/components/admin/students/students-list'
import { listAdminStudents } from '@/lib/admin/identity'

export const metadata: Metadata = { title: 'Students' }

export default async function Page() {
  const result = await listAdminStudents()
  if (!result.ok) {
    return <AdminStudents students={[]} loadError={result.message} />
  }
  return <AdminStudents students={result.students} />
}
