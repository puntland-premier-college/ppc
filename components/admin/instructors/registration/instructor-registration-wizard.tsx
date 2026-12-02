'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition, type ReactNode } from 'react'

import { RegistrationProgress } from '@/components/admin/students/registration/registration-progress'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import {
  registerInstructor,
  removeInstructorRegistrationDocument,
  saveInstructorRegistrationStep,
  startInstructorRegistration,
  uploadInstructorRegistrationDocument,
} from '@/lib/admin/instructor-registration/actions'
import {
  ACADEMIC_TITLES,
  ACADEMIC_TITLE_LABELS,
  DEGREE_LABELS,
  DEGREE_VALUES,
  EMPLOYMENT_TYPES,
  EMPLOYMENT_TYPE_LABELS,
  INSTRUCTOR_DOCUMENT_LABELS,
  INSTRUCTOR_DOCUMENT_TYPES,
  INSTRUCTOR_STEPS,
  INSTRUCTOR_STEP_LABELS,
  REQUIRED_INSTRUCTOR_DOCUMENTS,
  TEACHING_LANGUAGES,
  emptyInstructorForm,
  type InstructorDocumentMeta,
  type InstructorFormOptions,
  type InstructorFormState,
  type InstructorStep,
} from '@/lib/admin/instructor-registration/types'
import {
  MAX_INSTRUCTOR_AGE,
  MIN_INSTRUCTOR_AGE,
  validateInstructorStep,
  type FieldIssue,
} from '@/lib/admin/instructor-registration/validate'
import { isoYearsBefore } from '@/lib/admin/student-registration/validate'

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024
const ALLOWED_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const RELATIONSHIPS = ['Spouse', 'Parent', 'Sibling', 'Child', 'Relative', 'Friend', 'Other']
const GENDER_LABELS: Record<string, string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
  prefer_not_to_say: 'Prefer not to say',
}

type TextKey = {
  [K in keyof InstructorFormState]: InstructorFormState[K] extends string ? K : never
}[keyof InstructorFormState]

export function InstructorRegistrationWizard({
  options,
  optionsError,
  initialAdmissionId,
  initialForm,
  initialDocuments,
  initialStep,
}: {
  options: InstructorFormOptions | null
  optionsError?: string | null
  initialAdmissionId?: string
  initialForm?: InstructorFormState
  initialDocuments?: InstructorDocumentMeta[]
  initialStep?: InstructorStep
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [admissionId, setAdmissionId] = useState(initialAdmissionId ?? '')
  const [step, setStep] = useState<InstructorStep>(initialStep ?? 'personal')
  const [form, setForm] = useState<InstructorFormState>(initialForm ?? emptyInstructorForm())
  const [documents, setDocuments] = useState<InstructorDocumentMeta[]>(initialDocuments ?? [])
  const [error, setError] = useState('')
  const [fieldIssues, setFieldIssues] = useState<FieldIssue[]>([])
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState<{ instructorNumber: string; message: string } | null>(null)

  const stepIndex = INSTRUCTOR_STEPS.indexOf(step)
  const departments = useMemo(
    () => (options?.departments ?? []).filter((d) => d.facultyId === form.facultyId),
    [options, form.facultyId],
  )

  function update<K extends keyof InstructorFormState>(key: K, value: InstructorFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setFieldIssues((prev) => prev.filter((issue) => issue.field !== key))
  }

  function invalid(field: string): true | undefined {
    return fieldIssues.some((issue) => issue.field === field) ? true : undefined
  }

  function clearMessages() {
    setError('')
    setFieldIssues([])
    setNotice('')
  }

  function showIssues(issues: FieldIssue[]) {
    setFieldIssues(issues)
    setNotice('')
    setError(issues.length === 1 ? issues[0].message : `Please fix ${issues.length} fields before continuing.`)
    const first = issues[0]?.field
    if (first) {
      requestAnimationFrame(() => {
        const target = document.querySelector<HTMLElement>(
          `.admission-step-card [name="${first}"], .admission-step-card [data-document="${first}"]`,
        )
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        target?.focus({ preventScroll: true })
      })
    }
  }

  function syncUrl(id: string, next: InstructorStep) {
    router.replace(`/admin/instructors/new?draft=${encodeURIComponent(id)}&step=${next}`)
  }

  function goToStep(next: InstructorStep, id = admissionId) {
    clearMessages()
    setStep(next)
    if (id) syncUrl(id, next)
  }

  function ensureDraft(then: (id: string) => void) {
    if (admissionId) {
      then(admissionId)
      return
    }
    startTransition(async () => {
      setError('')
      const result = await startInstructorRegistration()
      if (!result.ok) {
        setError(result.message)
        return
      }
      // Only take the id: the new draft row is blank and must not overwrite typed data.
      setAdmissionId(result.admissionId)
      syncUrl(result.admissionId, step)
      then(result.admissionId)
    })
  }

  function saveIssues(save: { message: string; field?: string }) {
    if (save.field) showIssues([{ field: save.field, message: save.message }])
    else setError(save.message)
  }

  function goNext() {
    if (!options) {
      setError(optionsError || 'Form options are unavailable.')
      return
    }
    const issues = validateInstructorStep(step, form, options, documents)
    if (issues.length > 0) {
      showIssues(issues)
      return
    }
    ensureDraft((id) => {
      startTransition(async () => {
        const save = await saveInstructorRegistrationStep({ admissionId: id, step, form })
        if (!save.ok) {
          saveIssues(save)
          return
        }
        setDocuments(save.documents)
        goToStep(INSTRUCTOR_STEPS[Math.min(stepIndex + 1, INSTRUCTOR_STEPS.length - 1)], id)
        setNotice('Progress saved.')
        window.scrollTo({ top: 0, behavior: 'smooth' })
      })
    })
  }

  function saveDraftOnly() {
    ensureDraft((id) => {
      startTransition(async () => {
        clearMessages()
        const save = await saveInstructorRegistrationStep({ admissionId: id, step, form })
        if (!save.ok) {
          saveIssues(save)
          return
        }
        setDocuments(save.documents)
        setNotice('Draft saved.')
        syncUrl(id, step)
      })
    })
  }

  function onUpload(documentType: string, input: HTMLInputElement) {
    const file = input.files?.[0] ?? null
    input.value = ''
    if (!file) return
    if (!ALLOWED_UPLOAD_TYPES.includes(file.type)) {
      showIssues([{ field: documentType, message: 'File must be PDF, JPEG, PNG, or WebP.' }])
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showIssues([
        {
          field: documentType,
          message: `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB. Files must be 4 MB or smaller.`,
        },
      ])
      return
    }
    ensureDraft((id) => {
      startTransition(async () => {
        setError('')
        const body = new FormData()
        body.set('admissionId', id)
        body.set('documentType', documentType)
        body.set('file', file)
        const result = await uploadInstructorRegistrationDocument(body)
        if (!result.ok) {
          showIssues([{ field: documentType, message: result.message }])
          return
        }
        setDocuments(result.documents)
        setFieldIssues((prev) => prev.filter((issue) => issue.field !== documentType))
        setNotice(`${INSTRUCTOR_DOCUMENT_LABELS[documentType as keyof typeof INSTRUCTOR_DOCUMENT_LABELS]} uploaded.`)
      })
    })
  }

  function onRemoveDocument(documentId: string) {
    if (!admissionId) return
    startTransition(async () => {
      setError('')
      const result = await removeInstructorRegistrationDocument({ admissionId, documentId })
      if (!result.ok) {
        setError(result.message)
        return
      }
      setDocuments(result.documents)
      setNotice('Document removed.')
    })
  }

  function onRegister() {
    if (!options || !admissionId || submitting) return
    for (const candidate of INSTRUCTOR_STEPS) {
      if (candidate === 'review') continue
      const stepIssues = validateInstructorStep(candidate, form, options, documents)
      if (stepIssues.length > 0) {
        goToStep(candidate)
        showIssues(stepIssues)
        return
      }
    }
    setSubmitting(true)
    startTransition(async () => {
      setError('')
      const result = await registerInstructor({ admissionId, form })
      setSubmitting(false)
      if (!result.ok) {
        saveIssues(result)
        return
      }
      setSuccess({ instructorNumber: result.instructorNumber, message: result.message })
    })
  }

  // Small field builders keep the markup readable; every control gets name + aria-invalid.
  const text = (key: TextKey, label: string, props: { type?: string; required?: boolean; span?: boolean; autoComplete?: string; min?: string | number; max?: string | number; placeholder?: string } = {}) => (
    <label className={props.span ? 'admission-span-2' : undefined}>
      {label}
      {props.required ? ' *' : ''}
      <input
        name={key}
        aria-invalid={invalid(key)}
        type={props.type ?? 'text'}
        value={form[key] as string}
        min={props.min}
        max={props.max}
        placeholder={props.placeholder}
        autoComplete={props.autoComplete}
        onChange={(e) => update(key, e.target.value as never)}
      />
    </label>
  )

  const area = (key: TextKey, label: string, rows = 3) => (
    <label className="admission-span-2">
      {label}
      <textarea
        name={key}
        aria-invalid={invalid(key)}
        rows={rows}
        value={form[key] as string}
        onChange={(e) => update(key, e.target.value as never)}
      />
    </label>
  )

  const select = (
    key: TextKey,
    label: string,
    choices: ReadonlyArray<readonly [string, string]>,
    props: { required?: boolean; placeholder?: string; disabled?: boolean; onChange?: (value: string) => void } = {},
  ) => (
    <label>
      {label}
      {props.required ? ' *' : ''}
      <select
        name={key}
        aria-invalid={invalid(key)}
        value={form[key] as string}
        disabled={props.disabled}
        onChange={(e) => (props.onChange ? props.onChange(e.target.value) : update(key, e.target.value as never))}
      >
        <option value="">{props.placeholder ?? 'Select'}</option>
        {choices.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )

  if (success) {
    return (
      <section className="dashboard-content admin-students-page admission-registration-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Instructor administration"
          title="Instructor registered"
          description="The instructor account, profile and employment details were created."
        />
        <Notice tone="success">{success.message}</Notice>
        <div className="admission-success-panel">
          <p>
            Official Instructor ID: <strong>{success.instructorNumber}</strong>
          </p>
          <p className="profile-muted">
            Share the temporary password securely. The instructor must change it on first login.
          </p>
          <div className="admission-nav-actions">
            <Link className="button" href={`/admin/instructors/${encodeURIComponent(success.instructorNumber)}`}>
              Open instructor profile
            </Link>
            <Link className="outline-button" href="/admin/instructors">
              Back to instructors
            </Link>
            <a className="outline-button" href="/admin/instructors/new">
              Register another instructor
            </a>
          </div>
        </div>
      </section>
    )
  }

  const review = (title: string, target: InstructorStep, rows: Array<[string, ReactNode]>) => (
    <div className="admission-review-section">
      <div className="admission-review-heading">
        <h3>{title}</h3>
        <button type="button" className="outline-button" onClick={() => goToStep(target)}>
          Edit
        </button>
      </div>
      <dl className="admission-review-grid">
        {rows.map(([dt, dd]) => (
          <div key={dt}>
            <dt>{dt}</dt>
            <dd>{dd || '—'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )

  const facultyName = options?.faculties.find((f) => f.id === form.facultyId)?.name
  const departmentName = options?.departments.find((d) => d.id === form.departmentId)?.name

  return (
    <section className="dashboard-content admin-students-page admission-registration-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Instructor administration"
        title="Register New Instructor"
        description="Complete the HR intake to create the instructor account, store qualifications and documents, and set up employment."
      >
        <Link className="outline-button" href="/admin/instructors">
          Back to instructors
        </Link>
      </PageHeader>

      {optionsError ? <Notice tone="error">{optionsError}</Notice> : null}
      {notice && !error ? <Notice tone="success">{notice}</Notice> : null}

      <RegistrationProgress current={step} steps={INSTRUCTOR_STEPS} labels={INSTRUCTOR_STEP_LABELS} />

      <div className="admission-step-card">
        <div className="admission-step-heading">
          <h2>{INSTRUCTOR_STEP_LABELS[step]}</h2>
          <p>
            Step {stepIndex + 1} of {INSTRUCTOR_STEPS.length}
          </p>
        </div>

        {step === 'personal' ? (
          <div className="edit-form-grid admission-form-grid">
            {text('firstName', 'First Name', { required: true, autoComplete: 'given-name' })}
            {text('middleName', 'Middle Name')}
            {text('lastName', 'Last Name', { required: true, autoComplete: 'family-name' })}
            {select('gender', 'Gender', Object.entries(GENDER_LABELS), { required: true, placeholder: 'Select gender' })}
            {text('dateOfBirth', 'Date of Birth', {
              type: 'date',
              required: true,
              min: isoYearsBefore(MAX_INSTRUCTOR_AGE),
              max: isoYearsBefore(MIN_INSTRUCTOR_AGE),
            })}
            {text('placeOfBirth', 'Place of Birth')}
            {text('nationality', 'Nationality', { required: true })}
            {text('nationalId', 'National ID / Passport No.', { required: true })}
            {select(
              'maritalStatus',
              'Marital Status',
              [
                ['single', 'Single'],
                ['married', 'Married'],
                ['divorced', 'Divorced'],
                ['widowed', 'Widowed'],
                ['other', 'Other'],
              ],
              { placeholder: 'Optional' },
            )}
          </div>
        ) : null}

        {step === 'contact' ? (
          <div className="edit-form-grid admission-form-grid">
            {text('phone', 'Primary Phone', { required: true, autoComplete: 'tel' })}
            {text('whatsappPhone', 'WhatsApp Number')}
            {text('email', 'Email Address (login)', { type: 'email', required: true, span: true, autoComplete: 'email' })}
            {text('country', 'Country', { required: true })}
            {text('stateRegion', 'State / Region')}
            {text('city', 'City', { required: true })}
            {area('residentialAddress', 'Residential Address')}
          </div>
        ) : null}

        {step === 'emergency' ? (
          <div className="edit-form-grid admission-form-grid">
            {text('emergencyFullName', 'Full Name', { required: true })}
            {select('emergencyRelationship', 'Relationship', RELATIONSHIPS.map((r) => [r, r] as const), {
              required: true,
              placeholder: 'Select relationship',
            })}
            {text('emergencyPhone', 'Phone Number', { required: true })}
            {text('emergencyAltPhone', 'Alternative Phone')}
            {area('emergencyAddress', 'Address')}
          </div>
        ) : null}

        {step === 'qualifications' ? (
          <div className="edit-form-grid admission-form-grid">
            {select('highestDegree', 'Highest Degree', DEGREE_VALUES.map((d) => [d, DEGREE_LABELS[d]] as const), {
              required: true,
              placeholder: 'Select degree',
            })}
            {text('fieldOfStudy', 'Field of Study', { required: true, placeholder: 'e.g. Computer Science' })}
            {text('degreeInstitution', 'Institution', { required: true })}
            {text('degreeCountry', 'Country of Institution')}
            {text('degreeYear', 'Graduation Year', {
              type: 'number',
              required: true,
              min: 1950,
              max: new Date().getFullYear(),
            })}
            <fieldset
              className="instructor-languages"
              data-document="teachingLanguages"
              aria-invalid={invalid('teachingLanguages')}
            >
              <legend>Teaching Languages *</legend>
              {TEACHING_LANGUAGES.map((lang) => (
                <label key={lang} className="admission-checkbox">
                  <input
                    type="checkbox"
                    name="teachingLanguages"
                    checked={form.teachingLanguages.includes(lang)}
                    onChange={(e) =>
                      update(
                        'teachingLanguages',
                        e.target.checked
                          ? [...form.teachingLanguages, lang]
                          : form.teachingLanguages.filter((l) => l !== lang),
                      )
                    }
                  />
                  {lang}
                </label>
              ))}
            </fieldset>
            {area('otherCertifications', 'Other Certifications / Training (optional)')}
          </div>
        ) : null}

        {step === 'experience' ? (
          <div className="edit-form-grid admission-form-grid">
            {text('yearsExperience', 'Years of Teaching Experience', { type: 'number', required: true, min: 0, max: 60 })}
            {text('specialization', 'Specialization / Subjects', { required: true, placeholder: 'e.g. Databases, Networking' })}
            {text('previousEmployer', 'Previous Employer')}
            {text('previousPosition', 'Previous Position')}
            {area('bio', 'Short Bio (shown on the instructor profile)', 4)}
          </div>
        ) : null}

        {step === 'employment' ? (
          <div className="edit-form-grid admission-form-grid">
            {select('facultyId', 'Faculty', (options?.faculties ?? []).map((f) => [f.id, `${f.code} — ${f.name}`] as const), {
              required: true,
              placeholder: 'Select faculty',
              onChange: (value) => {
                update('facultyId', value)
                update('departmentId', '')
              },
            })}
            {select('departmentId', 'Department', departments.map((d) => [d.id, `${d.code} — ${d.name}`] as const), {
              required: true,
              placeholder: 'Select department',
              disabled: !form.facultyId,
            })}
            {select('academicTitle', 'Academic Title', ACADEMIC_TITLES.map((t) => [t, ACADEMIC_TITLE_LABELS[t]] as const), {
              required: true,
              placeholder: 'Select title',
            })}
            {select('employmentType', 'Employment Type', EMPLOYMENT_TYPES.map((t) => [t, EMPLOYMENT_TYPE_LABELS[t]] as const), {
              required: true,
              placeholder: 'Select type',
            })}
            {text('employmentStartDate', 'Start Date', { type: 'date', required: true })}
            {text('contractEndDate', 'Contract End Date', {
              type: 'date',
              required: form.employmentType === 'contract' || form.employmentType === 'visiting',
              min: form.employmentStartDate || undefined,
            })}
            <label>
              Temporary Password *
              <input
                name="temporaryPassword"
                aria-invalid={invalid('temporaryPassword')}
                type="password"
                autoComplete="new-password"
                value={form.temporaryPassword}
                onChange={(e) => update('temporaryPassword', e.target.value)}
              />
            </label>
            {select('accountStatus', 'Account Status', [['Active', 'Active'], ['Pending', 'Pending']], {
              placeholder: 'Select status',
            })}
            <p className="profile-muted admission-span-2">
              Instructor ID is allocated automatically as INS-YYYY-NNN. The temporary password is never stored on the
              draft; the instructor must change it on first login.
            </p>
          </div>
        ) : null}

        {step === 'documents' ? (
          <div className="admission-documents">
            {INSTRUCTOR_DOCUMENT_TYPES.map((type) => {
              const existing = documents.find((doc) => doc.documentType === type)
              const required = REQUIRED_INSTRUCTOR_DOCUMENTS.includes(type)
              return (
                <div key={type} className="admission-document-row" aria-invalid={invalid(type)}>
                  <div>
                    <strong>
                      {INSTRUCTOR_DOCUMENT_LABELS[type]}
                      {required ? ' *' : ''}
                    </strong>
                    <p className="profile-muted">
                      {existing
                        ? `${existing.fileName} (${Math.max(1, Math.round(existing.byteSize / 1024))} KB)`
                        : 'No file uploaded'}
                    </p>
                  </div>
                  <div className="admission-document-actions">
                    <label className="outline-button admission-file-button" aria-disabled={pending || undefined}>
                      {existing ? 'Replace' : 'Upload'}
                      <input
                        type="file"
                        className="sr-only"
                        data-document={type}
                        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                        disabled={pending}
                        onChange={(e) => onUpload(type, e.currentTarget)}
                      />
                    </label>
                    {existing ? (
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => onRemoveDocument(existing.id)}
                        disabled={pending}
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            })}
            <p className="profile-muted">
              Accepted formats: PDF, JPG, JPEG, PNG, WebP. Max 4 MB per file. Files are stored in a private bucket.
            </p>
          </div>
        ) : null}

        {step === 'review' ? (
          <div className="admission-review">
            {review('Personal Information', 'personal', [
              ['Name', [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ')],
              ['Gender', GENDER_LABELS[form.gender]],
              ['Date of Birth', form.dateOfBirth],
              ['Nationality', form.nationality],
              ['National ID / Passport', form.nationalId],
            ])}
            {review('Contact & Address', 'contact', [
              ['Phone', form.phone],
              ['WhatsApp', form.whatsappPhone],
              ['Email (login)', form.email],
              ['Location', [form.city, form.stateRegion, form.country].filter(Boolean).join(', ')],
            ])}
            {review('Emergency Contact', 'emergency', [
              ['Name', form.emergencyFullName],
              ['Relationship', form.emergencyRelationship],
              ['Phone', form.emergencyPhone],
            ])}
            {review('Qualifications', 'qualifications', [
              ['Highest Degree', form.highestDegree ? DEGREE_LABELS[form.highestDegree] : ''],
              ['Field of Study', form.fieldOfStudy],
              ['Institution', form.degreeInstitution],
              ['Graduation Year', form.degreeYear],
              ['Teaching Languages', form.teachingLanguages.join(', ')],
            ])}
            {review('Experience', 'experience', [
              ['Years of Experience', form.yearsExperience],
              ['Specialization', form.specialization],
              ['Previous Employer', form.previousEmployer],
              ['Previous Position', form.previousPosition],
            ])}
            {review('Employment at PPC', 'employment', [
              ['Faculty', facultyName],
              ['Department', departmentName],
              ['Academic Title', form.academicTitle ? ACADEMIC_TITLE_LABELS[form.academicTitle] : ''],
              ['Employment Type', form.employmentType ? EMPLOYMENT_TYPE_LABELS[form.employmentType] : ''],
              ['Start Date', form.employmentStartDate],
              ['Contract End', form.contractEndDate],
            ])}
            {review(
              'Documents',
              'documents',
              documents.map((doc) => [INSTRUCTOR_DOCUMENT_LABELS[doc.documentType] ?? doc.documentType, doc.fileName]),
            )}
          </div>
        ) : null}

        {error ? (
          <Notice tone="error" className="admission-step-error">
            {fieldIssues.length > 1 ? (
              <span>
                {error}
                <ul>
                  {fieldIssues.map((issue) => (
                    <li key={issue.field + issue.message}>{issue.message}</li>
                  ))}
                </ul>
              </span>
            ) : (
              error
            )}
          </Notice>
        ) : null}

        <div className="admission-nav-actions">
          <button
            type="button"
            className="outline-button"
            onClick={() => stepIndex > 0 && goToStep(INSTRUCTOR_STEPS[stepIndex - 1])}
            disabled={stepIndex === 0 || pending || submitting}
          >
            Previous
          </button>
          <button
            type="button"
            className="outline-button"
            onClick={saveDraftOnly}
            disabled={pending || submitting || step === 'review'}
          >
            Save draft
          </button>
          {step !== 'review' ? (
            <button type="button" className="button" onClick={goNext} disabled={pending || submitting || !options}>
              Continue
            </button>
          ) : (
            <button
              type="button"
              className="button"
              onClick={onRegister}
              disabled={pending || submitting || !options || !admissionId}
            >
              {submitting ? 'Registering…' : 'Register Instructor'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
