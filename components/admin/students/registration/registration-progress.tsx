import {
  ADMISSION_STEPS,
  ADMISSION_STEP_LABELS,
} from "@/lib/admin/student-registration/types"

/** Step tracker for the registration wizards. Defaults to the student steps. */
export function RegistrationProgress<S extends string>({
  current,
  steps = ADMISSION_STEPS as unknown as readonly S[],
  labels = ADMISSION_STEP_LABELS as unknown as Record<S, string>,
}: {
  current: S
  steps?: readonly S[]
  labels?: Record<S, string>
}) {
  const currentIndex = steps.indexOf(current)

  return (
    <ol className="admission-progress" aria-label="Registration steps">
      {steps.map((step, index) => {
        const state =
          index < currentIndex
            ? "done"
            : index === currentIndex
              ? "current"
              : "upcoming"
        return (
          <li key={step} className={`admission-progress-item is-${state}`}>
            <span className="admission-progress-index" aria-hidden="true">
              {index + 1}
            </span>
            <span className="admission-progress-label">{labels[step]}</span>
          </li>
        )
      })}
    </ol>
  )
}
