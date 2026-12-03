import { Info } from 'lucide-react'
import type { ReactNode } from 'react'

import { PageHeader } from '@/components/shared/page-header'
import type { StudentOwnProfile } from '@/lib/student/profile'
import { formatCalendarDate } from '@/lib/timezone/somalia'

const GENDER: Record<string, string> = { male: 'Male', female: 'Female' }
const ACCOUNT: Record<string, string> = { active: 'Active student', suspended: 'Suspended', inactive: 'Inactive', archived: 'Archived' }
const ENROLLMENT: Record<string, string> = {
  pending: 'Pending',
  active: 'Active',
  suspended: 'Suspended',
  completed: 'Completed',
  withdrawn: 'Withdrawn',
  cancelled: 'Cancelled',
}

function Item({ label, children }: { label: string; children?: ReactNode }) {
  const empty = children === undefined || children === null || children === ''
  return (
    <div>
      <span>{label}</span>
      <strong className={empty ? 'profile-empty' : undefined}>{empty ? '—' : children}</strong>
    </div>
  )
}

export function StudentProfileView({ profile: p }: { profile: StudentOwnProfile }) {
  const prog = p.program
  return (
    <section className="dashboard-content profile-page">
      <PageHeader
        className="page-title-row profile-title"
        eyebrow="Student account"
        title="My Profile"
        description="Your details as recorded by the college."
      />

      <section className="profile-hero-card">
        <div className="profile-avatar-large">{p.initials}</div>
        <div className="profile-hero-copy">
          <div className="profile-status">{ACCOUNT[p.accountStatus] ?? p.accountStatus}</div>
          <h2>{p.name}</h2>
          <p>Student ID: {p.studentNumber}</p>
          {prog ? <span>{prog.name}</span> : null}
        </div>
      </section>

      <div className="profile-columns">
        <section className="profile-card">
          <div className="profile-card-heading">
            <div>
              <div className="eyebrow">Personal details</div>
              <h2>Personal information</h2>
            </div>
          </div>
          <div className="profile-fields">
            <Item label="Full name">{p.name}</Item>
            <Item label="Email address">{p.email}</Item>
            <Item label="Phone number">{p.personal.phone}</Item>
            <Item label="WhatsApp">{p.personal.whatsappPhone}</Item>
            <Item label="Gender">{GENDER[p.personal.gender] ?? p.personal.gender}</Item>
            <Item label="Date of birth">{p.personal.dateOfBirth ? formatCalendarDate(p.personal.dateOfBirth) : ''}</Item>
            <Item label="Nationality">{p.personal.nationality}</Item>
            <Item label="Location">{p.personal.location}</Item>
          </div>
        </section>

        <section className="profile-card">
          <div className="profile-card-heading">
            <div>
              <div className="eyebrow">Academic record</div>
              <h2>Academic information</h2>
            </div>
          </div>
          <div className="profile-fields">
            <Item label="Student ID">{p.studentNumber}</Item>
            <Item label="Program">{prog ? `${prog.name}${prog.code ? ` (${prog.code})` : ''}` : 'Not enrolled'}</Item>
            <Item label="Department">{prog?.department}</Item>
            <Item label="Academic year">{prog?.academicYear}</Item>
            <Item label="Semester">{prog?.semester}</Item>
            <Item label="Enrollment status">
              {prog ? <span className="inline-status">{ENROLLMENT[prog.enrollmentStatus] ?? prog.enrollmentStatus}</span> : ''}
            </Item>
            <Item label="Admission date">{p.admissionDate ? formatCalendarDate(p.admissionDate) : ''}</Item>
          </div>
        </section>

        {p.guardian || p.emergency || p.selfResponsible ? (
          <section className="profile-card">
            <div className="profile-card-heading">
              <div>
                <div className="eyebrow">Contacts</div>
                <h2>Guardian & emergency contact</h2>
              </div>
            </div>
            <div className="profile-fields">
              <Item label="Guardian">
                {p.selfResponsible
                  ? 'Self-responsible'
                  : p.guardian
                    ? `${p.guardian.name}${p.guardian.relationship ? ` · ${p.guardian.relationship}` : ''}`
                    : ''}
              </Item>
              {p.guardian ? <Item label="Guardian phone">{p.guardian.phone}</Item> : null}
              <Item label="Emergency contact">
                {p.emergency ? `${p.emergency.name}${p.emergency.relationship ? ` · ${p.emergency.relationship}` : ''}` : ''}
              </Item>
              <Item label="Emergency phone">{p.emergency?.phone}</Item>
            </div>
          </section>
        ) : null}
      </div>

      <p className="profile-help">
        <Info size={16} aria-hidden /> Something wrong or out of date? Contact the college registration office and they
        will update your record.
      </p>
    </section>
  )
}
