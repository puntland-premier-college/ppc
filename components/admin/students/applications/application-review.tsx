'use client'

import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  GraduationCap,
  HeartPulse,
  MapPin,
  RotateCcw,
  UserRound,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type ReactNode } from 'react'

import { Notice } from '@/components/shared/notice'
import { APPLICATION_STATUS_LABEL, type ApplicationDetail } from '@/lib/admin/online-applications-shared'
import { reviewApplicationAction } from '@/lib/admin/online-applications-actions'
import { formatCalendarDate, formatInstantInEat } from '@/lib/timezone/somalia'

const DOC_LABEL: Record<string, string> = {
  photo: 'Passport-size photo',
  national_id: 'National ID / passport',
  certificate: 'Secondary school certificate',
  transcript: 'Academic transcript',
  transfer_documents: 'Transfer documents',
  other: 'Other document',
}
const PILL: Record<string, string> = {
  submitted: 'tone-blue',
  under_review: 'tone-amber',
  draft: 'tone-orange',
  registered: 'tone-green',
  rejected: 'tone-red',
}

function Field({ label, value, wide }: { label: string; value?: ReactNode; wide?: boolean }) {
  const empty = value === undefined || value === null || value === ''
  return (
    <div className={wide ? 'app-field wide' : 'app-field'}>
      <dt>{label}</dt>
      <dd className={empty ? 'empty' : undefined}>{empty ? '—' : value}</dd>
    </div>
  )
}

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="asg-card">
      <h2>
        {icon} {title}
      </h2>
      {children}
    </section>
  )
}

export function ApplicationReview({ application: a, canManage }: { application: ApplicationDetail; canManage: boolean }) {
  const router = useRouter()
  const r = a.record as Record<string, string | number | boolean | null>
  const v = (k: string) => (r[k] == null ? '' : String(r[k]))
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')

  const act = (action: 'review' | 'start' | 'reject' | 'reopen') => {
    if (action === 'start' && !confirm('Start registration for this applicant? The registration form opens with their details filled in.')) return
    const fd = new FormData()
    fd.set('id', a.id)
    fd.set('action', action)
    if (action === 'reject') fd.set('note', note)
    startTransition(async () => {
      const result = await reviewApplicationAction(fd)
      if (!result.ok) {
        setMessage({ tone: 'error', text: result.message })
        return
      }
      if (result.redirectTo) {
        router.push(result.redirectTo)
        return
      }
      setMessage({ tone: 'success', text: result.message })
      setRejecting(false)
      router.refresh()
    })
  }

  const open = a.status === 'submitted' || a.status === 'under_review'
  const phone = (x: string) => (x ? <a href={`tel:${x.replace(/[^\d+]/g, '')}`}>{x}</a> : '')

  return (
    <section className="dashboard-content asg-page">
      <Link className="asg-back" href="/admin/students/applications">
        <ArrowLeft size={16} aria-hidden /> Online applications
      </Link>

      <header className="asg-head">
        <div>
          <p className="asg-eyebrow">Online application · {a.reference}</p>
          <h1>{a.name}</h1>
          <div className="asg-chips">
            <span className={`asg-pill ${PILL[a.status] ?? 'tone-grey'}`}>{APPLICATION_STATUS_LABEL[a.status] ?? a.status}</span>
            <span className="asg-chip">
              <GraduationCap size={15} aria-hidden /> {a.programName ? `${a.programName} (${a.programCode})` : 'No program'}
            </span>
            <span className="asg-chip">{a.admissionType === 'transfer' ? 'Transfer student' : 'New student'}</span>
            <span className="asg-chip">Submitted {a.submittedAt ? formatInstantInEat(a.submittedAt, { includeTimezoneLabel: false }) : '—'}</span>
          </div>
        </div>
      </header>

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      {a.status === 'rejected' && a.reviewNote ? (
        <div className="asg-banner tone-red">
          <span className="asg-banner-icon" aria-hidden>
            <XCircle size={22} />
          </span>
          <div>
            <strong>Rejected{a.reviewedBy ? ` by ${a.reviewedBy}` : ''}</strong>
            <p>{a.reviewNote}</p>
          </div>
        </div>
      ) : null}
      {a.status === 'draft' ? (
        <div className="asg-banner tone-orange">
          <span className="asg-banner-icon" aria-hidden>
            <UserPlus size={22} />
          </span>
          <div>
            <strong>Registration started</strong>
            <p>
              Continue in the registration form to choose the academic year and semester and create the student account.{' '}
              <Link href={`/admin/students/new?draft=${a.id}&step=admission`}>Continue registration →</Link>
            </p>
          </div>
        </div>
      ) : null}
      {a.status === 'registered' ? (
        <div className="asg-banner tone-green">
          <span className="asg-banner-icon" aria-hidden>
            <CheckCircle2 size={22} />
          </span>
          <div>
            <strong>Registered as a student</strong>
            <p>
              {a.studentNumber ? (
                <Link href={`/admin/students/${encodeURIComponent(a.studentNumber)}`}>Open student {a.studentNumber} →</Link>
              ) : (
                'The student account has been created.'
              )}
            </p>
          </div>
        </div>
      ) : null}

      <div className="asg-layout">
        <div className="asg-main">
          <Card icon={<UserRound size={18} aria-hidden />} title="Personal information">
            <dl className="app-fields">
              <Field label="Full name" value={a.name} wide />
              <Field label="Gender" value={v('gender') === 'male' ? 'Male' : v('gender') === 'female' ? 'Female' : ''} />
              <Field label="Date of birth" value={v('date_of_birth') ? formatCalendarDate(v('date_of_birth')) : ''} />
              <Field label="Place of birth" value={v('place_of_birth')} />
              <Field label="Nationality" value={v('nationality')} />
              <Field label="National ID / passport" value={v('national_id')} />
              <Field label="Marital status" value={v('marital_status')} />
            </dl>
          </Card>
          <Card icon={<MapPin size={18} aria-hidden />} title="Contact & address">
            <dl className="app-fields">
              <Field label="Phone" value={phone(v('phone'))} />
              <Field label="WhatsApp" value={phone(v('whatsapp_phone'))} />
              <Field label="Email" value={v('email') ? <a href={`mailto:${v('email')}`}>{v('email')}</a> : ''} wide />
              <Field label="Location" value={[v('city'), v('state_region'), v('country')].filter(Boolean).join(', ')} wide />
              <Field label="Home address" value={v('residential_address')} wide />
            </dl>
          </Card>
          <Card icon={<Users size={18} aria-hidden />} title="Parent / guardian">
            {r.self_responsible ? (
              <p className="asg-muted">The applicant is responsible for themselves.</p>
            ) : (
              <dl className="app-fields">
                <Field label="Full name" value={v('guardian_full_name')} />
                <Field label="Relationship" value={v('guardian_relationship')} />
                <Field label="Phone" value={phone(v('guardian_phone'))} />
                <Field label="Other phone" value={phone(v('guardian_alt_phone'))} />
                <Field label="Email" value={v('guardian_email')} />
                <Field label="Occupation" value={v('guardian_occupation')} />
              </dl>
            )}
          </Card>
          <Card icon={<HeartPulse size={18} aria-hidden />} title="Emergency contact">
            <dl className="app-fields">
              <Field label="Full name" value={v('emergency_full_name')} />
              <Field label="Relationship" value={v('emergency_relationship')} />
              <Field label="Phone" value={phone(v('emergency_phone'))} />
              <Field label="Other phone" value={phone(v('emergency_alt_phone'))} />
            </dl>
          </Card>
          <Card icon={<GraduationCap size={18} aria-hidden />} title="Previous education">
            <dl className="app-fields">
              <Field label="Highest level" value={v('highest_education_level')} />
              <Field label="School / institution" value={v('previous_school')} />
              <Field label="Qualification" value={v('qualification_obtained')} />
              <Field label="Year completed" value={v('graduation_year')} />
              <Field label="Country" value={v('previous_school_country')} />
              <Field label="City" value={v('previous_school_city')} />
              {r.is_transfer ? (
                <>
                  <Field label="Previous institution" value={v('transfer_previous_institution')} />
                  <Field label="Previous program" value={v('transfer_previous_program')} />
                  <Field label="Previous student ID" value={v('transfer_previous_student_id')} />
                  <Field label="Transfer notes" value={v('transfer_notes')} wide />
                </>
              ) : null}
            </dl>
          </Card>
        </div>

        <aside className="asg-side">
          <section className="asg-card">
            <h2>Program applied for</h2>
            <dl className="app-fields one">
              <Field label="Program" value={a.programName ? `${a.programName} (${a.programCode})` : ''} />
              <Field label="Department" value={a.departmentName} />
              <Field label="Faculty" value={a.facultyName} />
            </dl>
          </section>

          <section className="asg-card">
            <h2>
              <FileText size={18} aria-hidden /> Documents ({a.documents.length})
            </h2>
            {a.documents.length ? (
              <ul className="app-docs">
                {a.documents.map((d) => (
                  <li key={d.id}>
                    <span className="asg-file-icon" aria-hidden>
                      <FileText size={18} />
                    </span>
                    <span className="asg-file-name">
                      <strong>{DOC_LABEL[d.type] ?? d.type}</strong>
                      <small title={d.fileName}>{d.fileName}</small>
                    </span>
                    {d.url ? (
                      <a className="asg-icon-btn" href={d.url} target="_blank" rel="noopener noreferrer" aria-label={`View ${DOC_LABEL[d.type] ?? d.type}`}>
                        <Eye size={16} />
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="asg-muted">No documents were uploaded.</p>
            )}
          </section>

          {canManage && (open || a.status === 'rejected') ? (
            <section className="asg-card app-actions">
              <h2>Decision</h2>
              {open ? (
                <>
                  <button type="button" className="button" disabled={pending} onClick={() => act('start')}>
                    <UserPlus size={16} aria-hidden /> Accept &amp; start registration
                  </button>
                  {a.status === 'submitted' ? (
                    <button type="button" className="outline-button" disabled={pending} onClick={() => act('review')}>
                      <Eye size={16} aria-hidden /> Mark as under review
                    </button>
                  ) : null}
                  {!rejecting ? (
                    <button type="button" className="app-reject" disabled={pending} onClick={() => setRejecting(true)}>
                      <XCircle size={16} aria-hidden /> Reject application
                    </button>
                  ) : (
                    <div className="app-reject-box">
                      <label htmlFor="reject-note">Reason (kept on record)</label>
                      <textarea id="reject-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Required grades not met" />
                      <div>
                        <button type="button" className="outline-button" disabled={pending} onClick={() => setRejecting(false)}>
                          Cancel
                        </button>
                        <button type="button" className="app-reject solid" disabled={pending} onClick={() => act('reject')}>
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <button type="button" className="outline-button" disabled={pending} onClick={() => act('reopen')}>
                  <RotateCcw size={16} aria-hidden /> Reopen for review
                </button>
              )}
              <p className="asg-muted">Contact the applicant by phone or email to tell them the decision.</p>
            </section>
          ) : null}
        </aside>
      </div>
    </section>
  )
}
