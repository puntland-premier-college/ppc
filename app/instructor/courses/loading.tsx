import { PageHeader } from '@/components/shared/page-header'
import { Skeleton, StatValueSkeleton } from '@/components/shared/skeleton'
import { InstructorManagedCourseCardsSkeleton } from '@/components/shared/skeletons'
import { StatGrid } from '@/components/shared/stat-grid'

/** Route transition fallback — header labels stay real; only data slots shimmer. */
export default function InstructorCoursesLoading() {
  return (
    <section
      className="dashboard-content instructor-content courses-page"
      aria-busy="true"
      aria-live="polite"
    >
      <PageHeader
        className="courses-page-header"
        eyebrow="Teaching activity"
        title="My Courses"
        description="Manage your assigned courses, learning content, and student activity."
      >
        <div className="course-header-actions" aria-hidden="true">
          <Skeleton className="ppc-skeleton-filter" />
          <Skeleton className="ppc-skeleton-filter ppc-skeleton-filter-sm" />
        </div>
      </PageHeader>

      <StatGrid
        className="course-stats"
        items={[
          { label: 'Total courses', value: <StatValueSkeleton /> },
          { label: 'Active courses', value: <StatValueSkeleton /> },
          { label: 'Total students', value: <StatValueSkeleton /> },
          { label: 'Total lessons', value: <StatValueSkeleton /> },
        ]}
      />

      <div className="course-toolbar" aria-hidden="true">
        <div className="course-filters">
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
          <Skeleton className="ppc-skeleton-btn" />
        </div>
        <Skeleton className="ppc-skeleton-line ppc-skeleton-line-sm" />
      </div>

      <InstructorManagedCourseCardsSkeleton count={4} />
    </section>
  )
}
