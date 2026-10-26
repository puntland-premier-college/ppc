import { PageHeader } from '@/components/shared/page-header'
import { Skeleton, StatValueSkeleton } from '@/components/shared/skeleton'

/** Route transition fallback — page title stays real; roster slots shimmer. */
export default function InstructorStudentsLoading() {
  return (
    <section
      className="dashboard-content students-page"
      aria-busy="true"
      aria-live="polite"
    >
      <PageHeader
        className="students-header"
        eyebrow="Learner analytics"
        title="Students"
        description="View your students and monitor their learning progress."
      />
      <div className="student-stats">
        {['Total Students', 'Active Students', 'Average Course Progress', 'Students At Risk'].map(
          (label) => (
            <div key={label}>
              <span>{label}</span>
              <StatValueSkeleton />
            </div>
          ),
        )}
      </div>
      <div className="student-filters" aria-hidden="true">
        <Skeleton className="ppc-skeleton-filter" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
        <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
      </div>
      <div className="student-table-wrap">
        <table className="student-table">
          <caption className="sr-only">Loading enrolled students</caption>
          <thead>
            <tr>
              <th>Student</th>
              <th>Student ID</th>
              <th>Course</th>
              <th>Program</th>
              <th>Progress</th>
              <th>Assignments</th>
              <th>Last Activity</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 6 }, (_, row) => (
              <tr key={row}>
                {Array.from({ length: 9 }, (_, col) => (
                  <td key={col}>
                    <Skeleton className="ppc-skeleton-line" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
