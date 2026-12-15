import type { Metadata } from 'next'

import { StudentDocumentsView } from '@/components/student/documents'
import { Notice } from '@/components/shared/notice'
import { listMyDocuments } from '@/lib/student/documents'

export const metadata: Metadata = { title: 'My Documents' }
export const dynamic = 'force-dynamic'

export default async function Page() {
  const result = await listMyDocuments()
  if (!result.ok) {
    return (
      <section className="dashboard-content profile-page">
        <Notice tone="error">{result.message}</Notice>
      </section>
    )
  }
  return <StudentDocumentsView documents={result.documents} />
}
