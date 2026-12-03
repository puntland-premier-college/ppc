'use client'

import { ArrowLeft, Award, Briefcase, HeartPulse, Lock, MapPin, Save, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react'

import { Notice } from '@/components/shared/notice'
import { updateInstructorDetailsAction } from '@/lib/admin/instructor-edit-actions'
import type { InstructorEditData, InstructorEditField, InstructorEditValues } from '@/lib/admin/instructor-edit'
import {
  ACADEMIC_TITLE_LABELS,
  DEGREE_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  TEACHING_LANGUAGES,
} from '@/lib/admin/instructor-registration/types'

const RELATIONSHIPS = ['Spouse', 'Parent', 'Sibling', 'Child', 'Relative', 'Friend', 'Other']
const MARITAL = [
  ['single', 'Single'],
  ['married', 'Married'],
  ['divorced', 'Divorced'],
  ['widowed', 'Widowed'],
  ['other', 'Other'],
] as const

type Errors = Partial<Record<InstructorEditField, string>>
const entries = (o: Record<string, string>) => Object.entries(o) as Array<[string, string]>

export function InstructorEditForm({ data }: { data: InstructorEditData }) {
  const router = useRouter()
  const [values, setValues] = useState<InstructorEditValues>(data.values)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const full = data.hasRegistrationRecord
  const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(data.values), [values, data.values])
  const profileHref = `/admin/instructors/${encodeURIComponent(data.instructorNumber)}`
  const departments = data.options.departments.filter((d) => d.facultyId === values.facultyId)

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  const set = <K extends InstructorEditField>(key: K, value: InstructorEditValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const err = (key: InstructorEditField) => (errors[key] ? <small className="sed-error">{errors[key]}</small> : null)

  const text = (
    key: InstructorEditField,
    label: string,
    opts: { required?: boolean; type?: string; placeholder?: string; wide?: boolean } = {},
  ) => (
    <label className={`sed-field${opts.wide ? ' wide' : ''}${errors[key] ? ' has-error' : ''}`}>
      <span>
        {label}
        {opts.required ? <b aria-hidden> *</b> : null}
      </span>
      <input
        name={key}
        type={opts.type ?? 'text'}
        value={String(values[key] ?? '')}
        placeholder={opts.placeholder}
        aria-invalid={Boolean(errors[key])}
        onChange={(e) => set(key, e.target.value as never)}
      />
      {err(key)}
    </label>
  )

  const area = (key: InstructorEditField, label: string, required?: boolean) => (
    <label className={`sed-field wide${errors[key] ? ' has-error' : ''}`}>
      <span>
        {label}
        {required ? <b aria-hidden> *</b> : null}
      </span>
      <textarea
        name={key}
        rows={3}
        value={String(values[key] ?? '')}
        aria-invalid={Boolean(errors[key])}
        onChange={(e) => set(key, e.target.value as never)}
      />
      {err(key)}
    </label>
  )

  const select = (
    key: InstructorEditField,
    label: string,
    options: ReadonlyArray<readonly [string, string]>,
    required?: boolean,
    onChange?: (v: string) => void,
  ) => {
    const current = String(values[key] ?? '')
    const opts = current && !options.some(([v]) => v === current) ? [[current, current] as const, ...options] : options
    return (
      <label className={`sed-field${errors[key] ? ' has-error' : ''}`}>
        <span>
          {label}
          {required ? <b aria-hidden> *</b> : null}
        </span>
        <select
          name={key}
          value={current}
          aria-invalid={Boolean(errors[key])}
          onChange={(e) => (onChange ? onChange(e.target.value) : set(key, e.target.value as never))}
        >
          <option value="">Select…</option>
          {opts.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        {err(key)}
      </label>
    )
  }

  const save = () => {
    setMessage(null)
    const fd = new FormData()
    fd.set('instructorNumber', data.instructorNumber)
    for (const [k, v] of Object.entries(values)) {
      if (Array.isArray(v)) for (const item of v) fd.append(k, item)
      else fd.set(k, String(v ?? ''))
    }
    startTransition(async () => {
      const result = await updateInstructorDetailsAction(fd)
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {})
        setMessage(result.message)
        const first = result.fieldErrors ? Object.keys(result.fieldErrors)[0] : null
        if (first) document.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
        return
      }
      router.push(`${profileHref}?saved=1`)
      router.refresh()
    })
  }

  const sections: Array<{ id: string; label: string; icon: ReactNode; show: boolean }> = [
    { id: 'personal', label: 'Personal', icon: <UserRound size={16} />, show: true },
    { id: 'contact', label: 'Contact & address', icon: <MapPin size={16} />, show: true },
    { id: 'emergency', label: 'Emergency contact', icon: <HeartPulse size={16} />, show: full },
    { id: 'qualifications', label: 'Qualifications & experience', icon: <Award size={16} />, show: full },
    { id: 'employment', label: 'Employment at PPC', icon: <Briefcase size={16} />, show: true },
  ]
  const errorCount = Object.values(errors).filter(Boolean).length

  return (
    <section className="dashboard-content sed-page">
      <Link className="asg-back" href={profileHref}>
        <ArrowLeft size={16} aria-hidden /> Back to profile
      </Link>
      <header className="sed-head">
        <div>
          <p className="asg-eyebrow">Edit instructor</p>
          <h1>{[values.firstName, values.middleName, values.lastName].filter(Boolean).join(' ') || data.instructorNumber}</h1>
          <p className="asg-muted">
            {data.instructorNumber} · {data.email || 'No email'}
          </p>
        </div>
      </header>

      {message ? (
        <Notice tone="error">
          {message}
          {errorCount > 1 ? ` (${errorCount} fields)` : ''}
        </Notice>
      ) : null}

      <div className="sed-layout">
        <nav className="sed-nav" aria-label="Sections">
          {sections
            .filter((s) => s.show)
            .map((s) => (
              <a key={s.id} href={`#${s.id}`}>
                {s.icon}
                {s.label}
              </a>
            ))}
          <div className="sed-locked">
            <Lock size={14} aria-hidden />
            <p>
              Instructor ID and email can’t be changed here. Account status, course assignments and documents are
              managed from the <Link href={profileHref}>instructor’s profile</Link>.
            </p>
          </div>
        </nav>

        <form
          className="sed-form"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
          noValidate
        >
          <section id="personal" className="sed-card">
            <h2>
              <UserRound size={18} aria-hidden /> Personal information
            </h2>
            <div className="sed-grid">
              {text('firstName', 'First name', { required: true })}
              {text('middleName', 'Middle name')}
              {text('lastName', 'Last name', { required: true })}
              {select('gender', 'Gender', [['male', 'Male'], ['female', 'Female']], true)}
              {text('dateOfBirth', 'Date of birth', { required: true, type: 'date' })}
              {text('placeOfBirth', 'Place of birth')}
              {text('nationality', 'Nationality', { required: true })}
              {text('nationalId', 'National ID / passport no.', { required: true })}
              {select('maritalStatus', 'Marital status', MARITAL)}
            </div>
          </section>

          <section id="contact" className="sed-card">
            <h2>
              <MapPin size={18} aria-hidden /> Contact & address
            </h2>
            <div className="sed-grid">
              {text('phone', 'Phone', { required: full, type: 'tel', placeholder: '+252 …' })}
              {text('whatsappPhone', 'WhatsApp', { type: 'tel', placeholder: 'If different from phone' })}
              <label className="sed-field">
                <span>Email</span>
                <input value={data.email} readOnly disabled />
                <small className="sed-hint">Used to sign in — can’t be changed here.</small>
              </label>
              {text('country', 'Country', { required: full })}
              {text('stateRegion', 'State / region')}
              {text('city', 'City', { required: full })}
              {text('residentialAddress', 'Home address', { wide: true })}
            </div>
          </section>

          {full ? (
            <>
              <section id="emergency" className="sed-card">
                <h2>
                  <HeartPulse size={18} aria-hidden /> Emergency contact
                </h2>
                <div className="sed-grid">
                  {text('emergencyFullName', 'Full name', { required: true })}
                  {select('emergencyRelationship', 'Relationship', RELATIONSHIPS.map((r) => [r, r] as const), true)}
                  {text('emergencyPhone', 'Phone', { required: true, type: 'tel' })}
                  {text('emergencyAltPhone', 'Other phone', { type: 'tel' })}
                  {text('emergencyAddress', 'Address', { wide: true })}
                </div>
              </section>

              <section id="qualifications" className="sed-card">
                <h2>
                  <Award size={18} aria-hidden /> Qualifications & experience
                </h2>
                <div className="sed-grid">
                  {select('highestDegree', 'Highest degree', entries(DEGREE_LABELS), true)}
                  {text('fieldOfStudy', 'Field of study', { required: true })}
                  {text('degreeInstitution', 'Institution', { required: true })}
                  {text('degreeCountry', 'Country of study')}
                  {text('degreeYear', 'Graduation year', { required: true, type: 'number' })}
                  {text('yearsExperience', 'Years of teaching experience', { required: true, type: 'number' })}
                  {text('previousEmployer', 'Previous employer')}
                  {text('previousPosition', 'Previous position')}
                  <fieldset className={`sed-field${errors.teachingLanguages ? ' has-error' : ''}`}>
                    <span>
                      Teaching languages<b aria-hidden> *</b>
                    </span>
                    <div className="sed-chips">
                      {TEACHING_LANGUAGES.map((lang) => {
                        const on = values.teachingLanguages.includes(lang)
                        return (
                          <label key={lang} className={`sed-chip${on ? ' on' : ''}`}>
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() =>
                                set(
                                  'teachingLanguages',
                                  on ? values.teachingLanguages.filter((l) => l !== lang) : [...values.teachingLanguages, lang],
                                )
                              }
                            />
                            {lang}
                          </label>
                        )
                      })}
                    </div>
                    {err('teachingLanguages')}
                  </fieldset>
                  {area('otherCertifications', 'Other certifications')}
                </div>
              </section>
            </>
          ) : (
            <p className="sed-locked">
              This instructor was added before the full registration form, so emergency contact and qualification
              details are not stored for them. The other sections can still be edited.
            </p>
          )}

          <section id="employment" className="sed-card">
            <h2>
              <Briefcase size={18} aria-hidden /> Employment at PPC
            </h2>
            <div className="sed-grid">
              {select(
                'facultyId',
                'Faculty',
                data.options.faculties.map((f) => [f.id, `${f.name} (${f.code})`] as const),
                true,
                (v) => {
                  setValues((cur) => ({
                    ...cur,
                    facultyId: v,
                    departmentId: data.options.departments.some((d) => d.id === cur.departmentId && d.facultyId === v)
                      ? cur.departmentId
                      : '',
                  }))
                  setErrors((e) => ({ ...e, facultyId: undefined, departmentId: undefined }))
                },
              )}
              {select('departmentId', 'Department', departments.map((d) => [d.id, d.name] as const), true)}
              {select('academicTitle', 'Academic title', entries(ACADEMIC_TITLE_LABELS), true)}
              {select('employmentType', 'Employment type', entries(EMPLOYMENT_TYPE_LABELS), true)}
              {text('employmentStartDate', 'Start date', { required: true, type: 'date' })}
              {text('contractEndDate', 'Contract end date', {
                type: 'date',
                required: values.employmentType === 'contract' || values.employmentType === 'visiting',
              })}
              {!full ? select('highestDegree', 'Highest degree', entries(DEGREE_LABELS)) : null}
              {text('specialization', 'Specialization / subjects', { required: full, wide: true })}
              {area('bio', 'Short bio')}
            </div>
          </section>

          <div className={`sed-bar${dirty ? ' dirty' : ''}`}>
            <span>{dirty ? 'You have unsaved changes' : 'No changes yet'}</span>
            <div>
              <Link className="outline-button" href={profileHref}>
                Cancel
              </Link>
              <button type="submit" className="button" disabled={pending || !dirty}>
                <Save size={16} aria-hidden /> {pending ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  )
}
