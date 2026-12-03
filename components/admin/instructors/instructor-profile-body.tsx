import {
  BookOpen,
  Briefcase,
  ExternalLink,
  FileText,
  GraduationCap,
  HeartPulse,
  Image as ImageIcon,
  MapPin,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import Link from 'next/link'

import { Field, Phone, Section, ageOn, fileSize } from '@/components/admin/students/student-profile-body'
import type { InstructorFullProfile } from '@/lib/admin/instructor-profile'
import {
  ACADEMIC_TITLE_LABELS,
  DEGREE_LABELS,
  EMPLOYMENT_TYPE_LABELS,
} from '@/lib/admin/instructor-registration/types'
import { formatCalendarDate, formatInstantInEat } from '@/lib/timezone/somalia'
import type { Instructor } from '@/types'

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

function label<T extends string>(labels: Record<T, string>, value: string): string | undefined {
  return value ? (labels[value as T] ?? value) : undefined
}

export function InstructorProfileBody({
  instructor,
  profile,
}: {
  instructor: Instructor
  profile: InstructorFullProfile
}) {
  const r = profile.registration
  const e = profile.employment
  // Live profile values first: "Edit Instructor" updates the profile; the registration record is a snapshot.
  const dateOfBirth = instructor.dateOfBirth || r?.dateOfBirth || ''
  const phone = instructor.phone || r?.phone || ''
  const l = profile.live
  const pick = (live: string | undefined, snapshot: string | undefined) => live || snapshot || ''
  const gender = pick(l?.gender, r?.gender)
  const marital = pick(l?.maritalStatus, r?.maritalStatus)
  const whatsapp = pick(l?.whatsappPhone, r?.whatsappPhone)
  const location =
    [pick(l?.city, r?.city), pick(l?.stateRegion, r?.stateRegion), pick(l?.country, r?.country)].filter(Boolean).join(', ') ||
    instructor.city
  const age = dateOfBirth ? ageOn(dateOfBirth) : null

  return (
    <>
      <div className="student-profile-facts">
        <div>
          <span>Academic title</span>
          <strong>{label(ACADEMIC_TITLE_LABELS, e.academicTitle) ?? '—'}</strong>
          {e.employmentType ? <small>{label(EMPLOYMENT_TYPE_LABELS, e.employmentType)}</small> : null}
        </div>
        <div>
          <span>Department</span>
          <strong>{e.department || '—'}</strong>
          {e.faculty ? <small>{e.faculty}</small> : null}
        </div>
        <div>
          <span>Assigned courses</span>
          <strong>{profile.courses.length}</strong>
          <small>{profile.courses.filter((c) => c.status === 'active').length} active</small>
        </div>
        <div>
          <span>Employed since</span>
          <strong>{e.startDate ? formatCalendarDate(e.startDate) : '—'}</strong>
          {e.contractEndDate ? <small>Contract ends {formatCalendarDate(e.contractEndDate)}</small> : null}
        </div>
      </div>

      {!r ? (
        <p className="student-profile-note student-profile-legacy">
          This instructor was created before the registration form existed, so only basic account details are on
          record.
        </p>
      ) : null}

      <div className="student-profile-grid">
        <div className="student-profile-column">
          <Section icon={<UserRound />} title="Personal information">
            <dl className="student-profile-fields">
              <Field
                label="Full name"
                value={r ? [r.firstName, r.middleName, r.lastName].filter(Boolean).join(' ') : instructor.name}
                wide
              />
              <Field label="Gender" value={gender ? GENDER[gender] ?? gender : undefined} />
              <Field
                label="Date of birth"
                value={dateOfBirth ? `${formatCalendarDate(dateOfBirth)}${age !== null ? ` · ${age} yrs` : ''}` : undefined}
              />
              <Field label="Place of birth" value={pick(l?.placeOfBirth, r?.placeOfBirth)} />
              <Field label="Nationality" value={pick(l?.nationality, r?.nationality)} />
              <Field label="National ID / Passport" value={pick(l?.nationalId, r?.nationalId)} />
              <Field label="Marital status" value={marital ? MARITAL[marital] ?? marital : undefined} />
            </dl>
          </Section>

          <Section icon={<MapPin />} title="Contact & address">
            <dl className="student-profile-fields">
              <Field label="Phone" value={phone ? <Phone value={phone} /> : undefined} />
              <Field label="WhatsApp" value={whatsapp ? <Phone value={whatsapp} /> : undefined} />
              <Field
                label="Email"
                value={instructor.email ? <a href={`mailto:${instructor.email}`}>{instructor.email}</a> : undefined}
                wide
              />
              <Field
                label="Location"
                value={location}
                wide
              />
              <Field label="Residential address" value={pick(l?.residentialAddress, r?.residentialAddress)} wide />
            </dl>
          </Section>

          {r ? (
            <Section icon={<HeartPulse />} title="Emergency contact">
              <dl className="student-profile-fields">
                <Field label="Full name" value={r.emergency.fullName} />
                <Field label="Relationship" value={r.emergency.relationship} />
                <Field label="Phone" value={r.emergency.phone ? <Phone value={r.emergency.phone} /> : undefined} />
                <Field
                  label="Alternative phone"
                  value={r.emergency.altPhone ? <Phone value={r.emergency.altPhone} /> : undefined}
                />
                <Field label="Address" value={r.emergency.address} wide />
              </dl>
            </Section>
          ) : null}

          <Section icon={<BookOpen />} title={`Assigned courses (${profile.courses.length})`}>
            {profile.courses.length ? (
              <ul className="student-profile-documents">
                {profile.courses.map((course) => (
                  <li key={course.id}>
                    <span className="student-profile-doc-icon" aria-hidden="true">
                      <BookOpen />
                    </span>
                    <div>
                      <strong>{course.courseTitle || course.courseCode}</strong>
                      <span>
                        {[course.courseCode, course.program, course.semester].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    <span className="student-profile-tag">{course.status || '—'}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="student-profile-note">
                No courses assigned yet. Assign instructors to course offerings from{' '}
                <Link className="text-link" href="/admin/courses">
                  Courses
                </Link>
                .
              </p>
            )}
          </Section>
        </div>

        <div className="student-profile-column">
          <Section icon={<Briefcase />} title="Employment at PPC">
            <dl className="student-profile-fields">
              <Field label="Academic title" value={label(ACADEMIC_TITLE_LABELS, e.academicTitle)} />
              <Field label="Employment type" value={label(EMPLOYMENT_TYPE_LABELS, e.employmentType)} />
              <Field label="Faculty" value={e.faculty} wide />
              <Field label="Department" value={e.department} wide />
              <Field label="Start date" value={e.startDate ? formatCalendarDate(e.startDate) : undefined} />
              <Field
                label="Contract end"
                value={e.contractEndDate ? formatCalendarDate(e.contractEndDate) : undefined}
              />
              <Field label="Specialization / subjects" value={e.specialization || instructor.specialization} wide />
              <Field label="Bio" value={e.bio || instructor.bio} wide />
            </dl>
          </Section>

          {r ? (
            <Section icon={<GraduationCap />} title="Qualifications & experience">
              <dl className="student-profile-fields">
                <Field label="Highest degree" value={label(DEGREE_LABELS, r.qualifications.highestDegree)} />
                <Field label="Graduation year" value={r.qualifications.year} />
                <Field label="Field of study" value={r.qualifications.fieldOfStudy} wide />
                <Field
                  label="Institution"
                  value={[r.qualifications.institution, r.qualifications.country].filter(Boolean).join(', ')}
                  wide
                />
                <Field label="Teaching languages" value={r.qualifications.teachingLanguages.join(', ')} wide />
                <Field label="Other certifications" value={r.qualifications.otherCertifications} wide />
                <Field
                  label="Teaching experience"
                  value={r.experience.years ? `${r.experience.years} year${r.experience.years === '1' ? '' : 's'}` : undefined}
                />
                <Field label="Previous position" value={r.experience.previousPosition} />
                <Field label="Previous employer" value={r.experience.previousEmployer} wide />
              </dl>
            </Section>
          ) : null}

          {r ? (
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
              <Field label="Instructor ID" value={<span className="student-profile-mono">{instructor.id}</span>} />
              <Field label="Account status" value={instructor.status} />
              <Field label="Registered" value={r?.registeredAt ? formatInstantInEat(r.registeredAt) : undefined} />
              <Field label="Registered by" value={r?.registeredBy} />
            </dl>
          </Section>

          {r ? (
            <p className="student-profile-footnote">Document links expire after 10 minutes. Reload the page for fresh links.</p>
          ) : null}
        </div>
      </div>
    </>
  )
}
