import type { HTMLAttributes } from "react"

import { cn } from "@/lib/utils"

/**
 * Accessible skeleton primitive for async data placeholders.
 * Does not render fake numeric/text values that could look like real data.
 */
export function Skeleton({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("ppc-skeleton", className)}
      aria-hidden="true"
      {...props}
    />
  )
}

/** Placeholder for a dynamic statistic value (not the label/icon/card shell). */
export function StatValueSkeleton({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <Skeleton
      className={cn("ppc-skeleton-line ppc-skeleton-line-lg ppc-skeleton-stat-value", className)}
      {...props}
    />
  )
}

/** Placeholder for one dynamic list row body. */
export function ListItemSkeleton({
  className,
  lines = 2,
  ...props
}: HTMLAttributes<HTMLDivElement> & { lines?: number }) {
  return (
    <div className={cn("ppc-skeleton-list-item", className)} aria-hidden="true" {...props}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          className={cn(
            "ppc-skeleton-line",
            i === 0 ? undefined : "ppc-skeleton-line-sm",
          )}
        />
      ))}
    </div>
  )
}

/** Placeholder for dynamic content inside an already-rendered card shell. */
export function CardContentSkeleton({
  className,
  lines = 3,
  ...props
}: HTMLAttributes<HTMLDivElement> & { lines?: number }) {
  return (
    <div className={cn("ppc-skeleton-card-content", className)} aria-hidden="true" {...props}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          className={cn(
            "ppc-skeleton-line",
            i === 0
              ? "ppc-skeleton-line-sm"
              : i === 1
                ? "ppc-skeleton-line-xl"
                : "ppc-skeleton-line-md",
          )}
        />
      ))}
    </div>
  )
}
