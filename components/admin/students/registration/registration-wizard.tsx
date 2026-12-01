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
import { validateStep } from '@/lib/admin/student-registration/validate'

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
      setAdmissionId(result.admissionId)
      setForm((prev) => ({ ...prev, ...result.form, temporaryPassword: prev.temporaryPassword }))
      syncUrl(result.admissionId, step)
      then(result.admissionId)
    })
  }

  function goNext() {
    if (!options) {
      setError(optionsError || 'Form options are unavailable.')
      return
    }
    const issues = validateStep(step, form, options, documents)
    const filtered =
      step === 'admission'
        ? issues.filter((issue) => issue.field !== 'temporaryPassword')
        : issues
    // Still require temp password before leaving admission step
    if (step === 'admission' && form.temporaryPassword.length < 8) {
      setError('Temporary password must be at least 8 characters.')
      return
    }
    if (filtered.length > 0) {
      setError(filtered[0].message)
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
          setError(save.message)
          return
        }
        setDocuments(save.documents)
        setNotice('Progress saved.')
        const next = ADMISSION_STEPS[Math.min(stepIndex + 1, ADMISSION_STEPS.length - 1)]
        setStep(next)
        syncUrl(id, next)
      })
    })
  }

  function goPrev() {
    if (stepIndex <= 0) return
    const prev = ADMISSION_STEPS[stepIndex - 1]
    setError('')
    setStep(prev)
    if (admissionId) syncUrl(admissionId, prev)
  }

  function saveDraftOnly() {
    ensureDraft((id) => {
      startTransition(async () => {
        setError('')
        const save = await saveStudentRegistrationStep({
          admissionId: id,
          step,
          form,
        })
        if (!save.ok) {
          setError(save.message)
          return
        }
        setDocuments(save.documents)
        setNotice('Draft saved.')
        syncUrl(id, step)
      })
    })
  }

  function onUpload(documentType: string, file: File | null) {
    if (!file) return
    ensureDraft((id) => {
      startTransition(async () => {
        setError('')
        const body = new FormData()
        body.set('admissionId', id)
        body.set('documentType', documentType)
        body.set('file', file)
        const result = await uploadStudentRegistrationDocument(body)
        if (!result.ok) {
          setError(result.message)
          return
        }
        setDocuments(result.documents)
        setNotice('Document uploaded.')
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
    const issues = validateStep('review', form, options, documents)
    if (issues.length > 0) {
      setError(issues[0].message)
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
      {error ? <Notice tone="error">{error}</Notice> : null}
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
                value={form.firstName}
                onChange={(e) => update('firstName', e.target.value)}
                autoComplete="given-name"
              />
            </label>
            <label>
              Middle Name
              <input
                value={form.middleName}
                onChange={(e) => update('middleName', e.target.value)}
              />
            </label>
            <label>
              Last Name *
              <input
                value={form.lastName}
                onChange={(e) => update('lastName', e.target.value)}
                autoComplete="family-name"
              />
            </label>
            <label>
              Gender *
              <select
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
                value={form.dateOfBirth}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => update('dateOfBirth', e.target.value)}
              />
            </label>
            <label>
              Place of Birth
              <input
                value={form.placeOfBirth}
                onChange={(e) => update('placeOfBirth', e.target.value)}
              />
            </label>
            <label>
              Nationality *
              <input
                value={form.nationality}
                onChange={(e) => update('nationality', e.target.value)}
              />
            </label>
            <label>
              National ID / Passport
              <input
                value={form.nationalId}
                onChange={(e) => update('nationalId', e.target.value)}
              />
            </label>
            <label>
              Marital Status
              <select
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
                value={form.phone}
                onChange={(e) => update('phone', e.target.value)}
              />
            </label>
            <label>
              WhatsApp Number
              <input
                value={form.whatsappPhone}
                onChange={(e) => update('whatsappPhone', e.target.value)}
              />
            </label>
            <label>
              Email Address *
              <input
                type="email"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                autoComplete="email"
              />
            </label>
            <label>
              Country *
              <input
                value={form.country}
                onChange={(e) => update('country', e.target.value)}
              />
            </label>
            <label>
              State / Region *
              <input
                value={form.stateRegion}
                onChange={(e) => update('stateRegion', e.target.value)}
              />
            </label>
            <label>
              City *
              <input
                value={form.city}
                onChange={(e) => update('city', e.target.value)}
              />
            </label>
            <label className="admission-span-2">
              Residential Address
              <textarea
                rows={3}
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
                    value={form.guardianFullName}
                    onChange={(e) => update('guardianFullName', e.target.value)}
                  />
                </label>
                <label>
                  Relationship *
                  <select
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
                    value={form.guardianPhone}
                    onChange={(e) => update('guardianPhone', e.target.value)}
                  />
                </label>
                <label>
                  Alternative Phone
                  <input
                    value={form.guardianAltPhone}
                    onChange={(e) => update('guardianAltPhone', e.target.value)}
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    value={form.guardianEmail}
                    onChange={(e) => update('guardianEmail', e.target.value)}
                  />
                </label>
                <label>
                  Occupation
                  <input
                    value={form.guardianOccupation}
                    onChange={(e) => update('guardianOccupation', e.target.value)}
                  />
                </label>
                <label className="admission-span-2">
                  Address
                  <textarea
                    rows={3}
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
                value={form.emergencyFullName}
                onChange={(e) => update('emergencyFullName', e.target.value)}
              />
            </label>
            <label>
              Relationship *
              <select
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
                value={form.emergencyPhone}
                onChange={(e) => update('emergencyPhone', e.target.value)}
              />
            </label>
            <label>
              Alternative Phone
              <input
                value={form.emergencyAltPhone}
                onChange={(e) => update('emergencyAltPhone', e.target.value)}
              />
            </label>
            <label className="admission-span-2">
              Address
              <textarea
                rows={3}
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
                value={form.previousSchool}
                onChange={(e) => update('previousSchool', e.target.value)}
              />
            </label>
            <label>
              Country
              <input
                value={form.previousSchoolCountry}
                onChange={(e) => update('previousSchoolCountry', e.target.value)}
              />
            </label>
            <label>
              City
              <input
                value={form.previousSchoolCity}
                onChange={(e) => update('previousSchoolCity', e.target.value)}
              />
            </label>
            <label>
              Qualification Obtained *
              <input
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
                    value={form.transferPreviousInstitution}
                    onChange={(e) =>
                      update('transferPreviousInstitution', e.target.value)
                    }
                  />
                </label>
                <label>
                  Previous Program *
                  <input
                    value={form.transferPreviousProgram}
                    onChange={(e) =>
                      update('transferPreviousProgram', e.target.value)
                    }
                  />
                </label>
                <label>
                  Previous Student ID
                  <input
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
                value={form.admissionDate}
                onChange={(e) => update('admissionDate', e.target.value)}
              />
            </label>
            <label>
              Admission Type *
              <select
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
                value={form.temporaryPassword}
                onChange={(e) => update('temporaryPassword', e.target.value)}
                autoComplete="new-password"
              />
            </label>
            <label>
              Account Status
              <select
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
                <div key={type} className="admission-document-row">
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
                    <label className="outline-button admission-file-button">
                      {existing ? 'Replace' : 'Upload'}
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                        hidden
                        onChange={(e) =>
                          onUpload(type, e.target.files?.[0] ?? null)
                        }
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
              Accepted formats: PDF, JPG, JPEG, PNG, WebP. Max 10 MB per file.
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
                    onClick={() => {
                      setStep(target)
                      if (admissionId) syncUrl(admissionId, target)
                    }}
                  >
                    Edit
                  </button>
                </div>
                {target === 'personal' ? (
                  <dl className="admission-review-grid">
                    <div><dt>Name</dt><dd>{[form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ')}</dd></div>
                    <div><dt>Gender</dt><dd>{form.gender || '—'}</dd></div>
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
                    <div><dt>Type</dt><dd>{form.admissionType || '—'}</dd></div>
                    <div><dt>Study Level</dt><dd>{form.studyLevel || '—'}</dd></div>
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
                          {doc.documentType}: {doc.fileName}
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
