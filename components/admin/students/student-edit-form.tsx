'use client'

import { ArrowLeft, GraduationCap, HeartPulse, Lock, MapPin, Save, UserRound, Users } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react'

import { Notice } from '@/components/shared/notice'
import { updateStudentDetailsAction } from '@/lib/admin/student-edit-actions'
import type { EditField, StudentEditData, StudentEditValues } from '@/lib/admin/student-edit'

const EDUCATION_LEVELS = ['Secondary School', 'Diploma', 'Bachelor Degree', 'Other']
const RELATIONSHIPS = ['Parent', 'Guardian', 'Spouse', 'Sibling', 'Relative', 'Friend', 'Other']
const MARITAL = [
  ['single', 'Single'],
  ['married', 'Married'],
  ['divorced', 'Divorced'],
  ['widowed', 'Widowed'],
  ['other', 'Other'],
] as const

type Errors = Partial<Record<EditField, string>>

function withCurrent(options: string[], current: string): string[] {
  return current && !options.includes(current) ? [current, ...options] : options
}

export function StudentEditForm({ data }: { data: StudentEditData }) {
  const router = useRouter()
  const [values, setValues] = useState<StudentEditValues>(data.values)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const full = data.hasAdmissionRecord
  const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(data.values), [values, data.values])
  const profileHref = `/admin/students/${encodeURIComponent(data.studentNumber)}`

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  const set = <K extends EditField>(key: K, value: StudentEditValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const text = (key: EditField, label: string, opts: { required?: boolean; type?: string; placeholder?: string; wide?: boolean } = {}) => (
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
      {errors[key] ? <small className="sed-error">{errors[key]}</small> : null}
    </label>
  )

  const select = (key: EditField, label: string, options: ReadonlyArray<readonly [string, string]>, required?: boolean) => (
    <label className={`sed-field${errors[key] ? ' has-error' : ''}`}>
      <span>
        {label}
        {required ? <b aria-hidden> *</b> : null}
      </span>
      <select name={key} value={String(values[key] ?? '')} aria-invalid={Boolean(errors[key])} onChange={(e) => set(key, e.target.value as never)}>
        <option value="">Select…</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {errors[key] ? <small className="sed-error">{errors[key]}</small> : null}
    </label>
  )

  const listSelect = (key: EditField, label: string, list: string[], required?: boolean) =>
    select(key, label, withCurrent(list, String(values[key] ?? '')).map((x) => [x, x] as const), required)

  const save = () => {
    setMessage(null)
    const fd = new FormData()
    fd.set('studentNumber', data.studentNumber)
    for (const [k, v] of Object.entries(values)) fd.set(k, typeof v === 'boolean' ? String(v) : String(v ?? ''))
    startTransition(async () => {
      const result = await updateStudentDetailsAction(fd)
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
    { id: 'guardian', label: 'Parent / guardian', icon: <Users size={16} />, show: full },
    { id: 'emergency', label: 'Emergency contact', icon: <HeartPulse size={16} />, show: full },
    { id: 'education', label: 'Previous education', icon: <GraduationCap size={16} />, show: full },
  ]
  const errorCount = Object.values(errors).filter(Boolean).length

  return (
    <section className="dashboard-content sed-page">
      <Link className="asg-back" href={profileHref}>
        <ArrowLeft size={16} aria-hidden /> Back to profile
      </Link>
      <header className="sed-head">
        <div>
          <p className="asg-eyebrow">Edit student</p>
          <h1>{[values.firstName, values.middleName, values.lastName].filter(Boolean).join(' ') || data.studentNumber}</h1>
          <p className="asg-muted">
            {data.studentNumber} · {data.email || 'No email'}
          </p>
        </div>
      </header>

      {message ? <Notice tone="error">{message}{errorCount > 1 ? ` (${errorCount} fields)` : ''}</Notice> : null}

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
              Student ID and email can’t be changed here. Program, semester and status are changed from the{' '}
              <Link href={profileHref}>student’s profile</Link>.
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
              {text('nationalId', 'National ID / passport no.')}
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
              {text('stateRegion', 'State / region', { required: full })}
              {text('city', 'City', { required: full })}
              {text('residentialAddress', 'Home address', { wide: true, placeholder: 'District, street, house' })}
            </div>
          </section>

          {full ? (
            <>
              <section id="guardian" className="sed-card">
                <h2>
                  <Users size={18} aria-hidden /> Parent / guardian
                </h2>
                <label className="sed-check">
                  <input
                    type="checkbox"
                    checked={values.selfResponsible}
                    onChange={(e) => set('selfResponsible', e.target.checked)}
                  />
                  The student is responsible for themselves (no guardian)
                </label>
                {!values.selfResponsible ? (
                  <div className="sed-grid">
                    {text('guardianFullName', 'Full name', { required: true })}
                    {listSelect('guardianRelationship', 'Relationship', RELATIONSHIPS, true)}
                    {text('guardianPhone', 'Phone', { required: true, type: 'tel' })}
                    {text('guardianAltPhone', 'Other phone', { type: 'tel' })}
                    {text('guardianEmail', 'Email', { type: 'email' })}
                    {text('guardianOccupation', 'Occupation')}
                    {text('guardianAddress', 'Address', { wide: true })}
                  </div>
                ) : null}
              </section>

              <section id="emergency" className="sed-card">
                <h2>
                  <HeartPulse size={18} aria-hidden /> Emergency contact
                </h2>
                <div className="sed-grid">
                  {text('emergencyFullName', 'Full name', { required: true })}
                  {listSelect('emergencyRelationship', 'Relationship', RELATIONSHIPS, true)}
                  {text('emergencyPhone', 'Phone', { required: true, type: 'tel' })}
                  {text('emergencyAltPhone', 'Other phone', { type: 'tel' })}
                  {text('emergencyAddress', 'Address', { wide: true })}
                </div>
              </section>

              <section id="education" className="sed-card">
                <h2>
                  <GraduationCap size={18} aria-hidden /> Previous education
                </h2>
                <div className="sed-grid">
                  {listSelect('highestEducationLevel', 'Highest level', EDUCATION_LEVELS, true)}
                  {text('previousSchool', 'School / institution', { required: true })}
                  {text('qualificationObtained', 'Qualification', { required: true })}
                  {text('graduationYear', 'Graduation year', { required: true, type: 'number' })}
                  {text('previousSchoolCountry', 'Country')}
                  {text('previousSchoolCity', 'City')}
                </div>
                {data.isTransfer ? (
                  <>
                    <h3>Transfer details</h3>
                    <div className="sed-grid">
                      {text('transferPreviousInstitution', 'Previous institution', { required: true })}
                      {text('transferPreviousProgram', 'Previous program', { required: true })}
                      {text('transferPreviousStudentId', 'Previous student ID')}
                      {text('transferNotes', 'Notes', { wide: true })}
                    </div>
                  </>
                ) : null}
              </section>
            </>
          ) : (
            <p className="sed-locked">
              This student was added before the full registration form, so guardian, emergency contact and education
              details are not stored for them. Personal and contact details above can still be edited.
            </p>
          )}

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
