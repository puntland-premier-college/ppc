import {
  ADMISSION_STEPS,
  ADMISSION_STEP_LABELS,
  type AdmissionStep,
} from "@/lib/admin/student-registration/types"

export function RegistrationProgress({
  current,
}: {
  current: AdmissionStep
}) {
  const currentIndex = ADMISSION_STEPS.indexOf(current)

  return (
    <ol className="admission-progress" aria-label="Registration steps">
      {ADMISSION_STEPS.map((step, index) => {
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
            <span className="admission-progress-label">
              {ADMISSION_STEP_LABELS[step]}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
