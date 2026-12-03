import {
  BookOpen,
  ExternalLink,
  FileText,
  GraduationCap,
  HeartPulse,
  IdCard,
  Image as ImageIcon,
  MapPin,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { StudentEnrollmentActions } from '@/components/admin/students/student-enrollment-actions'
import type { StudentFullProfile } from '@/lib/admin/student-profile'
import { formatCalendarDate, formatInstantInEat } from '@/lib/timezone/somalia'
import type { Student } from '@/types'

const GENDER: Record<string, string> = {
  male: 'Male',
  female: 'Female',
}
const MARITAL: Record<string, string> = {
  single: 'Single',
  married: 'Married',
  divorced: 'Divorced',
  widowed: 'Widowed',
  other: 'Other',
}
const PROGRAM_TYPE: Record<string, string> = {
  bachelor: 'Bachelor Degree',
  diploma: 'Diploma',
  short_course: 'Short Course',
}
const ADMISSION_TYPE: Record<string, string> = { new: 'New Student', transfer: 'Transfer Student' }
const ENROLLMENT_STATUS: Record<string, string> = {
  pending: 'Pending',
  active: 'Active',
  suspended: 'Suspended',
  completed: 'Completed',
  withdrawn: 'Withdrawn',
  cancelled: 'Rejected',
}

export function ageOn(dateOfBirth: string, today = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth)
  if (!match) return null
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  let age = today.getFullYear() - y
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1
  return age >= 0 && age < 130 ? age : null
}

export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Empty values render as a muted dash so gaps are obvious but quiet. */
export function Field({ label, value, wide }: { label: string; value?: ReactNode; wide?: boolean }) {
  const empty = value === undefined || value === null || value === ''
  return (
    <div className={wide ? 'is-wide' : undefined}>
      <dt>{label}</dt>
      <dd className={empty ? 'is-empty' : undefined}>{empty ? '—' : value}</dd>
    </div>
  )
}

export function Section({
  icon,
  title,
  children,
  note,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
  note?: ReactNode
}) {
  return (
    <section className="student-profile-section">
      <h2>
        <span aria-hidden="true">{icon}</span>
        {title}
      </h2>
      {note ? <p className="student-profile-note">{note}</p> : null}
      {children}
    </section>
  )
}

export function Phone({ value }: { value: string }) {
  if (!value) return null
  return <a href={`tel:${value.replace(/[^\d+]/g, '')}`}>{value}</a>
}

export function StudentProfileBody({
  student,
  profile,
}: {
  student: Student
  profile: StudentFullProfile
}) {
  const a = profile.admission
  // Live profile values first: "Edit Student" updates the profile, while the admission
  // record is a snapshot frozen at registration.
  const dateOfBirth = student.dateOfBirth || a?.dateOfBirth || ""
  const phone = student.phone || a?.phone || ""
  const age = dateOfBirth ? ageOn(dateOfBirth) : null
  const l = profile.live
  const pick = (live: string | undefined, snapshot: string | undefined) => live || snapshot || ''
  const gender = pick(l?.gender, a?.gender)
  const marital = pick(l?.maritalStatus, a?.maritalStatus)
  const whatsapp = pick(l?.whatsappPhone, a?.whatsappPhone)
  const location =
    [pick(l?.city, a?.city), pick(l?.stateRegion, a?.stateRegion), pick(l?.country, a?.country)].filter(Boolean).join(', ') ||
    student.location

  return (
    <>
      <div className="student-profile-facts">
        <div>
          <span>Program</span>
          <strong>{profile.program ? profile.program.name : '—'}</strong>
          {profile.program ? <small>{profile.program.code}</small> : null}
        </div>
        <div>
          <span>Academic year</span>
          <strong>{profile.academicYear || '—'}</strong>
          {profile.semester ? <small>{profile.semester}</small> : null}
        </div>
        <div>
          <span>Enrollment</span>
          <strong>{profile.enrollment ? ENROLLMENT_STATUS[profile.enrollment.status] ?? profile.enrollment.status : 'Not enrolled'}</strong>
          {profile.enrollment ? <small>Since {formatCalendarDate(profile.enrollment.date)}</small> : null}
        </div>
        <div>
          <span>Admission</span>
          <strong>{a ? formatCalendarDate(a.admissionDate) : student.date}</strong>
          {a ? <small>{ADMISSION_TYPE[a.admissionType] ?? a.admissionType}</small> : null}
        </div>
      </div>

      {!a ? (
        <p className="student-profile-note student-profile-legacy">
          This student was added before the full registration form, so guardian, emergency contact and education
          details are not on record.
        </p>
      ) : null}

      <div className="student-profile-grid">
        <div className="student-profile-column">
          <Section icon={<UserRound />} title="Personal information">
            <dl className="student-profile-fields">
              <Field
                label="Full name"
                value={a ? [a.firstName, a.middleName, a.lastName].filter(Boolean).join(' ') : student.name}
                wide
              />
              <Field label="Gender" value={gender ? GENDER[gender] ?? gender : undefined} />
              <Field
                label="Date of birth"
                value={
                  dateOfBirth
                    ? `${formatCalendarDate(dateOfBirth)}${age !== null ? ` · ${age} yrs` : ''}`
                    : undefined
                }
              />
              <Field label="Place of birth" value={pick(l?.placeOfBirth, a?.placeOfBirth)} />
              <Field label="Nationality" value={pick(l?.nationality, a?.nationality)} />
              <Field label="National ID / Passport" value={pick(l?.nationalId, a?.nationalId)} />
              <Field label="Marital status" value={marital ? MARITAL[marital] ?? marital : undefined} />
            </dl>
          </Section>

          <Section icon={<MapPin />} title="Contact & address">
            <dl className="student-profile-fields">
              <Field label="Phone" value={phone ? <Phone value={phone} /> : undefined} />
              <Field label="WhatsApp" value={whatsapp ? <Phone value={whatsapp} /> : undefined} />
              <Field
                label="Email"
                value={student.email ? <a href={`mailto:${student.email}`}>{student.email}</a> : undefined}
                wide
              />
              <Field label="Location" value={location} wide />
              <Field label="Residential address" value={pick(l?.residentialAddress, a?.residentialAddress)} wide />
            </dl>
          </Section>

          {a ? (
            <Section
              icon={<Users />}
              title="Parent / guardian"
              note={a.selfResponsible ? 'The student is legally and financially responsible for themselves.' : undefined}
            >
              {!a.selfResponsible ? (
                <dl className="student-profile-fields">
                  <Field label="Full name" value={a.guardian.fullName} />
                  <Field label="Relationship" value={a.guardian.relationship} />
                  <Field label="Phone" value={(a.guardian.phone) ? <Phone value={a.guardian.phone} /> : undefined} />
                  <Field label="Alternative phone" value={(a.guardian.altPhone) ? <Phone value={a.guardian.altPhone} /> : undefined} />
                  <Field
                    label="Email"
                    value={a.guardian.email ? <a href={`mailto:${a.guardian.email}`}>{a.guardian.email}</a> : undefined}
                  />
                  <Field label="Occupation" value={a.guardian.occupation} />
                  <Field label="Address" value={a.guardian.address} wide />
                </dl>
              ) : null}
            </Section>
          ) : null}

          {a ? (
            <Section icon={<HeartPulse />} title="Emergency contact">
              <dl className="student-profile-fields">
                <Field label="Full name" value={a.emergency.fullName} />
                <Field label="Relationship" value={a.emergency.relationship} />
                <Field label="Phone" value={(a.emergency.phone) ? <Phone value={a.emergency.phone} /> : undefined} />
                <Field label="Alternative phone" value={(a.emergency.altPhone) ? <Phone value={a.emergency.altPhone} /> : undefined} />
                <Field label="Address" value={a.emergency.address} wide />
              </dl>
            </Section>
          ) : null}
        </div>

        <div className="student-profile-column">
          <Section icon={<GraduationCap />} title="Program & enrollment">
            <dl className="student-profile-fields">
              <Field label="Program" value={profile.program?.name} wide />
              <Field label="Program code" value={profile.program?.code} />
              <Field label="Level" value={profile.program ? PROGRAM_TYPE[profile.program.type] : undefined} />
              <Field label="Faculty" value={profile.program?.faculty} wide />
              <Field label="Department" value={profile.program?.department} wide />
              <Field label="Duration" value={profile.program?.duration} />
              <Field label="Academic year" value={profile.academicYear} />
              <Field label="Semester / intake" value={profile.semester} />
              <Field
                label="Enrollment status"
                value={profile.enrollment ? ENROLLMENT_STATUS[profile.enrollment.status] ?? profile.enrollment.status : undefined}
              />
            </dl>
            <StudentEnrollmentActions
              enrollment={profile.enrollment}
              semesterOptions={profile.semesterOptions}
              suggestedNextSemesterId={profile.suggestedNextSemesterId}
              disabled={student.status === 'Archived'}
            />
            {profile.enrollmentHistory.length > 1 ? (
              <>
                <h3 className="student-profile-subheading">Enrollment history</h3>
                <ol className="student-enrollment-history">
                  {profile.enrollmentHistory.map((row) => (
                    <li key={row.id} className={row.isCurrent ? 'is-current' : undefined}>
                      <span>
                        <strong>{[row.academicYear, row.semester].filter(Boolean).join(' · ') || row.programCode}</strong>
                        <small>
                          {row.programCode} · since {formatCalendarDate(row.date)}
                        </small>
                      </span>
                      <em>{ENROLLMENT_STATUS[row.status] ?? row.status}</em>
                    </li>
                  ))}
                </ol>
              </>
            ) : null}
          </Section>

          {a ? (
            <Section icon={<BookOpen />} title="Previous education">
              <dl className="student-profile-fields">
                <Field label="Highest level" value={a.education.highestLevel} />
                <Field label="Graduation year" value={a.education.graduationYear} />
                <Field label="School / institution" value={a.education.previousSchool} wide />
                <Field label="Qualification" value={a.education.qualification} wide />
                <Field
                  label="School location"
                  value={[a.education.city, a.education.country].filter(Boolean).join(', ')}
                  wide
                />
              </dl>
              {a.transfer.isTransfer ? (
                <>
                  <h3 className="student-profile-subheading">Transfer details</h3>
                  <dl className="student-profile-fields">
                    <Field label="Previous institution" value={a.transfer.previousInstitution} wide />
                    <Field label="Previous program" value={a.transfer.previousProgram} />
                    <Field label="Previous student ID" value={a.transfer.previousStudentId} />
                    <Field label="Notes / academic records" value={a.transfer.notes} wide />
                  </dl>
                </>
              ) : null}
            </Section>
          ) : null}

          {a ? (
            <Section icon={<FileText />} title={`Documents (${profile.documents.length})`}>
              {profile.documents.length ? (
                <ul className="student-profile-documents">
                  {profile.documents.map((doc) => (
                    <li key={doc.id}>
                      <span className="student-profile-doc-icon" aria-hidden="true">
                        {doc.mimeType.startsWith('image/') ? <ImageIcon /> : <FileText />}
                      </span>
                      <div>
                        <strong>{doc.label}</strong>
                        <span>
                          {doc.fileName} · {fileSize(doc.byteSize)}
                        </span>
                      </div>
                      {doc.url ? (
                        <a className="outline-button" href={doc.url} target="_blank" rel="noreferrer">
                          View <ExternalLink aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="student-profile-note">Unavailable</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="student-profile-note">No documents were uploaded.</p>
              )}
            </Section>
          ) : null}

          <Section icon={<ShieldCheck />} title="Account & record">
            <dl className="student-profile-fields">
              <Field label="Student ID" value={<span className="student-profile-mono">{student.id}</span>} />
              <Field label="Account status" value={student.status} />
              <Field label="Registered" value={a?.registeredAt ? formatInstantInEat(a.registeredAt) : student.date} />
              <Field label="Registered by" value={a?.registeredBy} />
            </dl>
          </Section>

          {a ? (
            <p className="student-profile-footnote">
              <IdCard aria-hidden="true" /> Document links expire after 10 minutes. Reload the page for fresh links.
            </p>
          ) : null}
        </div>
      </div>
    </>
  )
}
