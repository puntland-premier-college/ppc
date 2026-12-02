'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState, useTransition } from 'react'

import { RegistrationProgress } from '@/components/admin/students/registration/registration-progress'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import {
  registerStudentAdmission,
  removeStudentRegistrationDocument,
  saveStudentRegistrationStep,
  startStudentRegistration,
  uploadStudentRegistrationDocument,
} from '@/lib/admin/student-registration/actions'
import {
  ADMISSION_STEPS,
  ADMISSION_STEP_LABELS,
  emptyAdmissionFormState,
  type AdmissionDocumentMeta,
  type AdmissionFormState,
  type AdmissionStep,
  type RegistrationFormOptions,
} from '@/lib/admin/student-registration/types'
import {
  isoYearsBefore,
  MAX_STUDENT_AGE,
  MIN_STUDENT_AGE,
  validateStep,
  type FieldIssue,
} from '@/lib/admin/student-registration/validate'

/** Must match MAX_BYTES in lib/admin/student-registration/storage.ts. */
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024
const ALLOWED_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

const DOCUMENT_LABELS: Record<string, string> = {
  photo: 'Passport-size Photograph',
  national_id: 'National ID / Passport',
  certificate: 'Secondary School Certificate',
  transcript: 'Academic Transcript',
  transfer_documents: 'Transfer Supporting Documents',
  other: 'Other Supporting Documents',
}

const GENDER_LABELS: Record<string, string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
  prefer_not_to_say: 'Prefer not to say',
}

const STUDY_LEVEL_LABELS: Record<string, string> = {
  bachelor: 'Bachelor Degree',
  diploma: 'Diploma',
}

const ADMISSION_TYPE_LABELS: Record<string, string> = {
  new: 'New Student',
  transfer: 'Transfer Student',
}

const EDUCATION_LEVELS = [
  'Secondary School',
  'Diploma',
  'Bachelor Degree',
  'Other',
]

const RELATIONSHIPS = [
  'Parent',
  'Guardian',
  'Spouse',
  'Sibling',
  'Relative',
  'Friend',
  'Other',
]

export function RegistrationWizard({
  options,
  initialAdmissionId,
  initialForm,
  initialDocuments,
  initialStep,
  optionsError,
}: {
  options: RegistrationFormOptions | null
  initialAdmissionId?: string
  initialForm?: AdmissionFormState
  initialDocuments?: AdmissionDocumentMeta[]
  initialStep?: AdmissionStep
  optionsError?: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [admissionId, setAdmissionId] = useState(initialAdmissionId ?? '')
  const [step, setStep] = useState<AdmissionStep>(initialStep ?? 'personal')
  const [form, setForm] = useState<AdmissionFormState>(
    initialForm ?? emptyAdmissionFormState(),
  )
  const [documents, setDocuments] = useState<AdmissionDocumentMeta[]>(
    initialDocuments ?? [],
  )
  const [error, setError] = useState('')
  const [fieldIssues, setFieldIssues] = useState<FieldIssue[]>([])
  const [notice, setNotice] = useState('')
  const [success, setSuccess] = useState<{
    studentNumber: string
    message: string
  } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const stepIndex = ADMISSION_STEPS.indexOf(step)

  const departments = useMemo(
    () =>
      (options?.departments ?? []).filter((item) => item.facultyId === form.facultyId),
    [options, form.facultyId],
  )
  const programs = useMemo(
    () =>
      (options?.programs ?? []).filter(
        (item) =>
          item.departmentId === form.departmentId &&
          (!form.studyLevel || item.type === form.studyLevel),
      ),
    [options, form.departmentId, form.studyLevel],
  )
  const semesters = useMemo(
    () =>
      (options?.semesters ?? []).filter(
        (item) => item.academicYearId === form.academicYearId,
      ),
    [options, form.academicYearId],
  )

  function update<K extends keyof AdmissionFormState>(
    key: K,
    value: AdmissionFormState[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
    // Editing a flagged field clears its flag so the red border doesn't linger.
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

  /** Shows every problem on the step and moves focus to the first flagged control. */
  function showIssues(issues: FieldIssue[]) {
    setFieldIssues(issues)
    setNotice('')
    setError(
      issues.length === 1
        ? issues[0].message
        : `Please fix ${issues.length} fields before continuing.`,
    )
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

  function goToStep(next: AdmissionStep, id = admissionId) {
    clearMessages()
    setStep(next)
    if (id) syncUrl(id, next)
  }

  function syncUrl(nextAdmissionId: string, nextStep: AdmissionStep) {
    const params = new URLSearchParams()
    params.set('draft', nextAdmissionId)
    params.set('step', nextStep)
    router.replace(`/admin/students/new?${params.toString()}`)
  }

  function ensureDraft(then: (id: string) => void) {
    if (admissionId) {
      then(admissionId)
      return
    }
    startTransition(async () => {
      setError('')
      const result = await startStudentRegistration()
      if (!result.ok) {
        setError(result.message)
        return
      }
      // Only take the new id. The fresh draft row is blank, so merging its form
      // here would wipe what the admin already typed, and the next step save
      // (which writes the whole form) would then erase it from the database.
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
    const issues = validateStep(step, form, options, documents)
    if (issues.length > 0) {
      showIssues(issues)
      return
    }

    ensureDraft((id) => {
      startTransition(async () => {
        setError('')
        const save = await saveStudentRegistrationStep({
          admissionId: id,
          step,
          form,
        })
        if (!save.ok) {
          saveIssues(save)
          return
        }
        setDocuments(save.documents)
        const next = ADMISSION_STEPS[Math.min(stepIndex + 1, ADMISSION_STEPS.length - 1)]
        goToStep(next, id)
        setNotice('Progress saved.')
        window.scrollTo({ top: 0, behavior: 'smooth' })
      })
    })
  }

  function goPrev() {
    if (stepIndex <= 0) return
    goToStep(ADMISSION_STEPS[stepIndex - 1])
  }

  function saveDraftOnly() {
    ensureDraft((id) => {
      startTransition(async () => {
        clearMessages()
        const save = await saveStudentRegistrationStep({
          admissionId: id,
          step,
          form,
        })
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
    // Reset so picking the same file again (e.g. after Remove) still fires onChange.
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
        const result = await uploadStudentRegistrationDocument(body)
        if (!result.ok) {
          showIssues([{ field: documentType, message: result.message }])
          return
        }
        setDocuments(result.documents)
        setFieldIssues((prev) => prev.filter((issue) => issue.field !== documentType))
        setNotice(`${DOCUMENT_LABELS[documentType] ?? 'Document'} uploaded.`)
      })
    })
  }

  function onRemoveDocument(documentId: string) {
    if (!admissionId) return
    startTransition(async () => {
      setError('')
      const result = await removeStudentRegistrationDocument({
        admissionId,
        documentId,
      })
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
    // Send the admin to the first step that still has a problem (for example the
    // temporary password, which is never stored and is lost on page reload).
    for (const candidate of ADMISSION_STEPS) {
      if (candidate === 'review') continue
      const stepIssues = validateStep(candidate, form, options, documents)
      if (stepIssues.length > 0) {
        goToStep(candidate)
        showIssues(stepIssues)
        return
      }
    }
    const issues = validateStep('review', form, options, documents)
    if (issues.length > 0) {
      showIssues(issues)
      return
    }
    setSubmitting(true)
    startTransition(async () => {
      setError('')
      const result = await registerStudentAdmission({ admissionId, form })
      setSubmitting(false)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setSuccess({
        studentNumber: result.studentNumber,
        message: result.message,
      })
    })
  }

  if (success) {
    return (
      <section className="dashboard-content admin-students-page admission-registration-page">
        <PageHeader
          className="admin-page-header"
          eyebrow="Student administration"
          title="Student registered"
          description="The student account, admission record, and program enrollment were created."
        />
        <Notice tone="success">{success.message}</Notice>
        <div className="admission-success-panel">
          <p>
            Official Student ID: <strong>{success.studentNumber}</strong>
          </p>
          <p className="profile-muted">
            Share the temporary password with the student securely. They must
            change it on first login.
          </p>
          <div className="admission-nav-actions">
            <Link className="button" href={`/admin/students/${success.studentNumber}`}>
              Open student profile
            </Link>
            <Link className="outline-button" href="/admin/students">
              Back to students
            </Link>
            <Link className="outline-button" href="/admin/students/new">
              Register another student
            </Link>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="dashboard-content admin-students-page admission-registration-page">
      <PageHeader
        className="admin-page-header"
        eyebrow="Student administration"
        title="Register New Student"
        description="Complete the admission form to create the student account, store admission details, and enroll the student in a program."
      >
        <Link className="outline-button" href="/admin/students">
          Back to students
        </Link>
      </PageHeader>

      {optionsError ? <Notice tone="error">{optionsError}</Notice> : null}
      {notice && !error ? <Notice tone="success">{notice}</Notice> : null}

      <RegistrationProgress current={step} />

      <div className="admission-step-card">
        <div className="admission-step-heading">
          <h2>{ADMISSION_STEP_LABELS[step]}</h2>
          <p>
            Step {stepIndex + 1} of {ADMISSION_STEPS.length}
          </p>
        </div>

        {step === 'personal' ? (
          <div className="edit-form-grid admission-form-grid">
            <label>
              First Name *
              <input
                name="firstName"
                aria-invalid={invalid("firstName")}
                value={form.firstName}
                onChange={(e) => update('firstName', e.target.value)}
                autoComplete="given-name"
              />
            </label>
            <label>
              Middle Name
              <input
                name="middleName"
                aria-invalid={invalid("middleName")}
                value={form.middleName}
                onChange={(e) => update('middleName', e.target.value)}
              />
            </label>
            <label>
              Last Name *
              <input
                name="lastName"
                aria-invalid={invalid("lastName")}
                value={form.lastName}
                onChange={(e) => update('lastName', e.target.value)}
                autoComplete="family-name"
              />
            </label>
            <label>
              Gender *
              <select
                name="gender"
                aria-invalid={invalid("gender")}
                value={form.gender}
                onChange={(e) =>
                  update('gender', e.target.value as AdmissionFormState['gender'])
                }
              >
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </label>
            <label>
              Date of Birth *
              <input
                type="date"
                name="dateOfBirth"
                aria-invalid={invalid("dateOfBirth")}
                value={form.dateOfBirth}
                min={isoYearsBefore(MAX_STUDENT_AGE)}
                max={isoYearsBefore(MIN_STUDENT_AGE)}
                onChange={(e) => update('dateOfBirth', e.target.value)}
              />
            </label>
            <label>
              Place of Birth
              <input
                name="placeOfBirth"
                aria-invalid={invalid("placeOfBirth")}
                value={form.placeOfBirth}
                onChange={(e) => update('placeOfBirth', e.target.value)}
              />
            </label>
            <label>
              Nationality *
              <input
                name="nationality"
                aria-invalid={invalid("nationality")}
                value={form.nationality}
                onChange={(e) => update('nationality', e.target.value)}
              />
            </label>
            <label>
              National ID / Passport
              <input
                name="nationalId"
                aria-invalid={invalid("nationalId")}
                value={form.nationalId}
                onChange={(e) => update('nationalId', e.target.value)}
              />
            </label>
            <label>
              Marital Status
              <select
                name="maritalStatus"
                aria-invalid={invalid("maritalStatus")}
                value={form.maritalStatus}
                onChange={(e) =>
                  update(
                    'maritalStatus',
                    e.target.value as AdmissionFormState['maritalStatus'],
                  )
                }
              >
                <option value="">Optional</option>
                <option value="single">Single</option>
                <option value="married">Married</option>
                <option value="divorced">Divorced</option>
                <option value="widowed">Widowed</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>
        ) : null}

        {step === 'contact' ? (
          <div className="edit-form-grid admission-form-grid">
            <label>
              Primary Phone *
              <input
                name="phone"
                aria-invalid={invalid("phone")}
                value={form.phone}
                onChange={(e) => update('phone', e.target.value)}
              />
            </label>
            <label>
              WhatsApp Number
              <input
                name="whatsappPhone"
                aria-invalid={invalid("whatsappPhone")}
                value={form.whatsappPhone}
                onChange={(e) => update('whatsappPhone', e.target.value)}
              />
            </label>
            <label>
              Email Address *
              <input
                type="email"
                name="email"
                aria-invalid={invalid("email")}
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                autoComplete="email"
              />
            </label>
            <label>
              Country *
              <input
                name="country"
                aria-invalid={invalid("country")}
                value={form.country}
                onChange={(e) => update('country', e.target.value)}
              />
            </label>
            <label>
              State / Region *
              <input
                name="stateRegion"
                aria-invalid={invalid("stateRegion")}
                value={form.stateRegion}
                onChange={(e) => update('stateRegion', e.target.value)}
              />
            </label>
            <label>
              City *
              <input
                name="city"
                aria-invalid={invalid("city")}
                value={form.city}
                onChange={(e) => update('city', e.target.value)}
              />
            </label>
            <label className="admission-span-2">
              Residential Address
              <textarea
                rows={3}
                name="residentialAddress"
                aria-invalid={invalid("residentialAddress")}
                value={form.residentialAddress}
                onChange={(e) => update('residentialAddress', e.target.value)}
              />
            </label>
          </div>
        ) : null}

        {step === 'guardian' ? (
          <div className="edit-form-grid admission-form-grid">
            <label className="admission-span-2 admission-checkbox">
              <input
                type="checkbox"
                checked={form.selfResponsible}
                onChange={(e) => update('selfResponsible', e.target.checked)}
              />
              Student is legally / financially responsible for themselves
            </label>
            {!form.selfResponsible ? (
              <>
                <label>
                  Guardian Full Name *
                  <input
                    name="guardianFullName"
                    aria-invalid={invalid("guardianFullName")}
                    value={form.guardianFullName}
                    onChange={(e) => update('guardianFullName', e.target.value)}
                  />
                </label>
                <label>
                  Relationship *
                  <select
                    name="guardianRelationship"
                    aria-invalid={invalid("guardianRelationship")}
                    value={form.guardianRelationship}
                    onChange={(e) => update('guardianRelationship', e.target.value)}
                  >
                    <option value="">Select relationship</option>
                    {RELATIONSHIPS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Primary Phone *
                  <input
                    name="guardianPhone"
                    aria-invalid={invalid("guardianPhone")}
                    value={form.guardianPhone}
                    onChange={(e) => update('guardianPhone', e.target.value)}
                  />
                </label>
                <label>
                  Alternative Phone
                  <input
                    name="guardianAltPhone"
                    aria-invalid={invalid("guardianAltPhone")}
                    value={form.guardianAltPhone}
                    onChange={(e) => update('guardianAltPhone', e.target.value)}
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    name="guardianEmail"
                    aria-invalid={invalid("guardianEmail")}
                    value={form.guardianEmail}
                    onChange={(e) => update('guardianEmail', e.target.value)}
                  />
                </label>
                <label>
                  Occupation
                  <input
                    name="guardianOccupation"
                    aria-invalid={invalid("guardianOccupation")}
                    value={form.guardianOccupation}
                    onChange={(e) => update('guardianOccupation', e.target.value)}
                  />
                </label>
                <label className="admission-span-2">
                  Address
                  <textarea
                    rows={3}
                    name="guardianAddress"
                    aria-invalid={invalid("guardianAddress")}
                    value={form.guardianAddress}
                    onChange={(e) => update('guardianAddress', e.target.value)}
                  />
                </label>
              </>
            ) : (
              <p className="profile-muted admission-span-2">
                Guardian details are not required because the student is marked as
                self-responsible.
              </p>
            )}
          </div>
        ) : null}

        {step === 'emergency' ? (
          <div className="edit-form-grid admission-form-grid">
            <label>
              Full Name *
              <input
                name="emergencyFullName"
                aria-invalid={invalid("emergencyFullName")}
                value={form.emergencyFullName}
                onChange={(e) => update('emergencyFullName', e.target.value)}
              />
            </label>
            <label>
              Relationship *
              <select
                name="emergencyRelationship"
                aria-invalid={invalid("emergencyRelationship")}
                value={form.emergencyRelationship}
                onChange={(e) => update('emergencyRelationship', e.target.value)}
              >
                <option value="">Select relationship</option>
                {RELATIONSHIPS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Phone Number *
              <input
                name="emergencyPhone"
                aria-invalid={invalid("emergencyPhone")}
                value={form.emergencyPhone}
                onChange={(e) => update('emergencyPhone', e.target.value)}
              />
            </label>
            <label>
              Alternative Phone
              <input
                name="emergencyAltPhone"
                aria-invalid={invalid("emergencyAltPhone")}
                value={form.emergencyAltPhone}
                onChange={(e) => update('emergencyAltPhone', e.target.value)}
              />
            </label>
            <label className="admission-span-2">
              Address
              <textarea
                rows={3}
                name="emergencyAddress"
                aria-invalid={invalid("emergencyAddress")}
                value={form.emergencyAddress}
                onChange={(e) => update('emergencyAddress', e.target.value)}
              />
            </label>
          </div>
        ) : null}

        {step === 'education' ? (
          <div className="edit-form-grid admission-form-grid">
            <label>
              Admission Type *
              <select
                name="admissionType"
                aria-invalid={invalid("admissionType")}
                value={form.admissionType}
                onChange={(e) =>
                  update(
                    'admissionType',
                    e.target.value as AdmissionFormState['admissionType'],
                  )
                }
              >
                <option value="new">New Student</option>
                <option value="transfer">Transfer Student</option>
              </select>
            </label>
            <label>
              Highest Education Level *
              <select
                name="highestEducationLevel"
                aria-invalid={invalid("highestEducationLevel")}
                value={form.highestEducationLevel}
                onChange={(e) => update('highestEducationLevel', e.target.value)}
              >
                <option value="">Select level</option>
                {EDUCATION_LEVELS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Previous School / Institution *
              <input
                name="previousSchool"
                aria-invalid={invalid("previousSchool")}
                value={form.previousSchool}
                onChange={(e) => update('previousSchool', e.target.value)}
              />
            </label>
            <label>
              Country
              <input
                name="previousSchoolCountry"
                aria-invalid={invalid("previousSchoolCountry")}
                value={form.previousSchoolCountry}
                onChange={(e) => update('previousSchoolCountry', e.target.value)}
              />
            </label>
            <label>
              City
              <input
                name="previousSchoolCity"
                aria-invalid={invalid("previousSchoolCity")}
                value={form.previousSchoolCity}
                onChange={(e) => update('previousSchoolCity', e.target.value)}
              />
            </label>
            <label>
              Qualification Obtained *
              <input
                name="qualificationObtained"
                aria-invalid={invalid("qualificationObtained")}
                value={form.qualificationObtained}
                onChange={(e) => update('qualificationObtained', e.target.value)}
              />
            </label>
            <label>
              Graduation Year *
              <input
                type="number"
                min={1950}
                max={2100}
                name="graduationYear"
                aria-invalid={invalid("graduationYear")}
                value={form.graduationYear}
                onChange={(e) => update('graduationYear', e.target.value)}
              />
            </label>

            {form.admissionType === 'transfer' ? (
              <>
                <h3 className="admission-span-2">Transfer details</h3>
                <label>
                  Previous Institution *
                  <input
                    name="transferPreviousInstitution"
                    aria-invalid={invalid("transferPreviousInstitution")}
                    value={form.transferPreviousInstitution}
                    onChange={(e) =>
                      update('transferPreviousInstitution', e.target.value)
                    }
                  />
                </label>
                <label>
                  Previous Program *
                  <input
                    name="transferPreviousProgram"
                    aria-invalid={invalid("transferPreviousProgram")}
                    value={form.transferPreviousProgram}
                    onChange={(e) =>
                      update('transferPreviousProgram', e.target.value)
                    }
                  />
                </label>
                <label>
                  Previous Student ID
                  <input
                    name="transferPreviousStudentId"
                    aria-invalid={invalid("transferPreviousStudentId")}
                    value={form.transferPreviousStudentId}
                    onChange={(e) =>
                      update('transferPreviousStudentId', e.target.value)
                    }
                  />
                </label>
                <label className="admission-span-2">
                  Transfer Notes / Academic Records
                  <textarea
                    rows={3}
                    name="transferNotes"
                    aria-invalid={invalid("transferNotes")}
                    value={form.transferNotes}
                    onChange={(e) => update('transferNotes', e.target.value)}
                  />
                </label>
              </>
            ) : null}
          </div>
        ) : null}

        {step === 'admission' ? (
          <div className="edit-form-grid admission-form-grid">
            <label>
              Admission Date *
              <input
                type="date"
                name="admissionDate"
                aria-invalid={invalid("admissionDate")}
                value={form.admissionDate}
                onChange={(e) => update('admissionDate', e.target.value)}
              />
            </label>
            <label>
              Admission Type *
              <select
                name="admissionType"
                aria-invalid={invalid("admissionType")}
                value={form.admissionType}
                onChange={(e) =>
                  update(
                    'admissionType',
                    e.target.value as AdmissionFormState['admissionType'],
                  )
                }
              >
                <option value="new">New Student</option>
                <option value="transfer">Transfer Student</option>
              </select>
            </label>
            <label>
              Study Level *
              <select
                name="studyLevel"
                aria-invalid={invalid("studyLevel")}
                value={form.studyLevel}
                onChange={(e) => {
                  update(
                    'studyLevel',
                    e.target.value as AdmissionFormState['studyLevel'],
                  )
                  update('programId', '')
                }}
              >
                <option value="">Select study level</option>
                <option value="bachelor">Bachelor Degree</option>
                <option value="diploma">Diploma</option>
              </select>
            </label>
            <label>
              Academic Year *
              <select
                name="academicYearId"
                aria-invalid={invalid("academicYearId")}
                value={form.academicYearId}
                onChange={(e) => {
                  update('academicYearId', e.target.value)
                  update('semesterId', '')
                }}
              >
                <option value="">Select academic year</option>
                {(options?.academicYears ?? []).map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Faculty *
              <select
                name="facultyId"
                aria-invalid={invalid("facultyId")}
                value={form.facultyId}
                onChange={(e) => {
                  update('facultyId', e.target.value)
                  update('departmentId', '')
                  update('programId', '')
                }}
              >
                <option value="">Select faculty</option>
                {(options?.faculties ?? []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Department *
              <select
                name="departmentId"
                aria-invalid={invalid("departmentId")}
                value={form.departmentId}
                onChange={(e) => {
                  update('departmentId', e.target.value)
                  update('programId', '')
                }}
                disabled={!form.facultyId}
              >
                <option value="">Select department</option>
                {departments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Program *
              <select
                name="programId"
                aria-invalid={invalid("programId")}
                value={form.programId}
                onChange={(e) => update('programId', e.target.value)}
                disabled={!form.departmentId || !form.studyLevel}
              >
                <option value="">Select program</option>
                {programs.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Semester / Intake *
              <select
                name="semesterId"
                aria-invalid={invalid("semesterId")}
                value={form.semesterId}
                onChange={(e) => update('semesterId', e.target.value)}
                disabled={!form.academicYearId}
              >
                <option value="">Select semester</option>
                {semesters.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Temporary Password *
              <input
                type="password"
                name="temporaryPassword"
                aria-invalid={invalid("temporaryPassword")}
                value={form.temporaryPassword}
                onChange={(e) => update('temporaryPassword', e.target.value)}
                autoComplete="new-password"
              />
            </label>
            <label>
              Account Status
              <select
                name="accountStatus"
                aria-invalid={invalid("accountStatus")}
                value={form.accountStatus}
                onChange={(e) =>
                  update(
                    'accountStatus',
                    e.target.value as AdmissionFormState['accountStatus'],
                  )
                }
              >
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
              </select>
            </label>
            <p className="profile-muted admission-span-2">
              Student ID is allocated automatically as PPC-YYYY-NNN on registration.
              The temporary password is never shown again after submission; the
              student must change it on first login.
            </p>
          </div>
        ) : null}

        {step === 'documents' ? (
          <div className="admission-documents">
            {(
              [
                ['photo', 'Passport-size Photograph *'],
                ['national_id', 'National ID / Passport'],
                ['certificate', 'Secondary School Certificate *'],
                ['transcript', 'Academic Transcript *'],
                ...(form.admissionType === 'transfer'
                  ? ([['transfer_documents', 'Transfer Supporting Documents *']] as const)
                  : []),
                ['other', 'Other Supporting Documents'],
              ] as const
            ).map(([type, label]) => {
              const existing = documents.find((doc) => doc.documentType === type)
              return (
                <div
                  key={type}
                  className="admission-document-row"
                  aria-invalid={invalid(type)}
                >
                  <div>
                    <strong>{label}</strong>
                    {existing ? (
                      <p className="profile-muted">
                        {existing.fileName} ({Math.round(existing.byteSize / 1024)} KB)
                      </p>
                    ) : (
                      <p className="profile-muted">No file uploaded</p>
                    )}
                  </div>
                  <div className="admission-document-actions">
                    <label
                      className="outline-button admission-file-button"
                      aria-disabled={pending || undefined}
                    >
                      {existing ? 'Replace' : 'Upload'}
                      {/* sr-only (not hidden) keeps the picker reachable by keyboard. */}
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
              Accepted formats: PDF, JPG, JPEG, PNG, WebP. Max 4 MB per file.
              Files are stored in a private bucket.
            </p>
          </div>
        ) : null}

        {step === 'review' ? (
          <div className="admission-review">
            {(
              [
                ['Personal Information', 'personal'],
                ['Contact Information', 'contact'],
                ['Parent / Guardian', 'guardian'],
                ['Emergency Contact', 'emergency'],
                ['Previous Education', 'education'],
                ['Admission & Program', 'admission'],
                ['Required Documents', 'documents'],
              ] as const
            ).map(([title, target]) => (
              <div key={target} className="admission-review-section">
                <div className="admission-review-heading">
                  <h3>{title}</h3>
                  <button
                    type="button"
                    className="outline-button"
                    onClick={() => goToStep(target)}
                  >
                    Edit
                  </button>
                </div>
                {target === 'personal' ? (
                  <dl className="admission-review-grid">
                    <div><dt>Name</dt><dd>{[form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ')}</dd></div>
                    <div><dt>Gender</dt><dd>{GENDER_LABELS[form.gender] || '—'}</dd></div>
                    <div><dt>Date of Birth</dt><dd>{form.dateOfBirth || '—'}</dd></div>
                    <div><dt>Nationality</dt><dd>{form.nationality || '—'}</dd></div>
                    <div><dt>National ID</dt><dd>{form.nationalId || '—'}</dd></div>
                  </dl>
                ) : null}
                {target === 'contact' ? (
                  <dl className="admission-review-grid">
                    <div><dt>Phone</dt><dd>{form.phone || '—'}</dd></div>
                    <div><dt>WhatsApp</dt><dd>{form.whatsappPhone || '—'}</dd></div>
                    <div><dt>Email</dt><dd>{form.email || '—'}</dd></div>
                    <div><dt>Location</dt><dd>{[form.city, form.stateRegion, form.country].filter(Boolean).join(', ')}</dd></div>
                  </dl>
                ) : null}
                {target === 'guardian' ? (
                  <dl className="admission-review-grid">
                    {form.selfResponsible ? (
                      <div><dt>Status</dt><dd>Self-responsible</dd></div>
                    ) : (
                      <>
                        <div><dt>Name</dt><dd>{form.guardianFullName || '—'}</dd></div>
                        <div><dt>Relationship</dt><dd>{form.guardianRelationship || '—'}</dd></div>
                        <div><dt>Phone</dt><dd>{form.guardianPhone || '—'}</dd></div>
                      </>
                    )}
                  </dl>
                ) : null}
                {target === 'emergency' ? (
                  <dl className="admission-review-grid">
                    <div><dt>Name</dt><dd>{form.emergencyFullName || '—'}</dd></div>
                    <div><dt>Relationship</dt><dd>{form.emergencyRelationship || '—'}</dd></div>
                    <div><dt>Phone</dt><dd>{form.emergencyPhone || '—'}</dd></div>
                  </dl>
                ) : null}
                {target === 'education' ? (
                  <dl className="admission-review-grid">
                    <div><dt>Level</dt><dd>{form.highestEducationLevel || '—'}</dd></div>
                    <div><dt>School</dt><dd>{form.previousSchool || '—'}</dd></div>
                    <div><dt>Qualification</dt><dd>{form.qualificationObtained || '—'}</dd></div>
                    <div><dt>Year</dt><dd>{form.graduationYear || '—'}</dd></div>
                  </dl>
                ) : null}
                {target === 'admission' ? (
                  <dl className="admission-review-grid">
                    <div><dt>Type</dt><dd>{ADMISSION_TYPE_LABELS[form.admissionType] || '—'}</dd></div>
                    <div><dt>Study Level</dt><dd>{STUDY_LEVEL_LABELS[form.studyLevel] || '—'}</dd></div>
                    <div><dt>Program</dt><dd>{options?.programs.find((p) => p.id === form.programId)?.name || '—'}</dd></div>
                    <div><dt>Academic Year</dt><dd>{options?.academicYears.find((y) => y.id === form.academicYearId)?.name || '—'}</dd></div>
                    <div><dt>Semester</dt><dd>{options?.semesters.find((s) => s.id === form.semesterId)?.name || '—'}</dd></div>
                    <div><dt>Admission Date</dt><dd>{form.admissionDate || '—'}</dd></div>
                  </dl>
                ) : null}
                {target === 'documents' ? (
                  <ul className="admission-review-docs">
                    {documents.length ? (
                      documents.map((doc) => (
                        <li key={doc.id}>
                          {DOCUMENT_LABELS[doc.documentType] ?? doc.documentType}: {doc.fileName}
                        </li>
                      ))
                    ) : (
                      <li>No documents uploaded</li>
                    )}
                  </ul>
                ) : null}
              </div>
            ))}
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
            onClick={goPrev}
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
            <button
              type="button"
              className="button"
              onClick={goNext}
              disabled={pending || submitting || !options}
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              className="button"
              onClick={onRegister}
              disabled={pending || submitting || !options || !admissionId}
            >
              {submitting ? 'Registering…' : 'Register Student'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
