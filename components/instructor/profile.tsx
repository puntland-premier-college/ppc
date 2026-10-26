'use client'

import { Pencil } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { useImagePreview } from '@/hooks/use-image-preview'
import { updateInstructorOwnProfile } from '@/lib/instructor/profile-actions'
import { formatDayMonthYear } from '@/lib/format'
import type { InstructorPortalProfile } from '@/types'

export function InstructorProfileView({
  profile,
  loadError,
}: {
  profile: InstructorPortalProfile | null
  loadError?: string | null
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  )
  const [password, setPassword] = useState(false)
  const [pending, startTransition] = useTransition()
  const avatar = useImagePreview()

  if (loadError || !profile) {
    return (
      <section className="dashboard-content instructor-profile-page">
        <PageHeader
          className="profile-title-row"
          eyebrow="Instructor account"
          title="My Profile"
          description="Manage your professional details and account preferences."
        />
        <Notice tone="error">
          {loadError || 'Your instructor profile could not be loaded.'}
        </Notice>
      </section>
    )
  }

  const statusClass =
    profile.statusLabel === 'Active'
      ? 'active'
      : profile.statusLabel === 'Suspended'
        ? 'suspended'
        : 'inactive'

  const onSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      const result = await updateInstructorOwnProfile(formData)
      if (!result.ok) {
        setNotice({ text: result.message, tone: 'error' })
        return
      }
      setEditing(false)
      setNotice({ text: result.message, tone: 'success' })
      router.refresh()
    })
  }

  return (
    <section className="dashboard-content instructor-profile-page">
      <PageHeader
        className="profile-title-row"
        eyebrow="Instructor account"
        title="My Profile"
        description="Manage your professional details and account preferences."
      >
        {!editing ? (
          <button
            type="button"
            className="button"
            onClick={() => {
              setEditing(true)
              setNotice(null)
            }}
          >
            <Pencil /> Edit Profile
          </button>
        ) : null}
      </PageHeader>

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {!editing ? (
        <>
          <section className="instructor-profile-hero">
            <div className="instructor-avatar-large">
              {avatar.preview ? (
                <img src={avatar.preview} alt={`${profile.name} profile`} />
              ) : (
                profile.initials
              )}
            </div>
            <div>
              <div className="eyebrow">Instructor</div>
              <h2>{profile.name}</h2>
              <p>Instructor ID: {profile.id}</p>
              <span className={`account-status ${statusClass}`}>{profile.statusLabel}</span>
            </div>
          </section>
          <div className="instructor-profile-grid">
            <section className="instructor-profile-card">
              <div className="eyebrow">Personal information</div>
              <h2>Personal Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Full Name</dt>
                  <dd>{profile.name}</dd>
                </div>
                <div>
                  <dt>Email Address</dt>
                  <dd>{profile.email || '—'}</dd>
                </div>
                <div>
                  <dt>Phone Number</dt>
                  <dd>{profile.phone || '—'}</dd>
                </div>
                <div>
                  <dt>Date of Birth</dt>
                  <dd>
                    {profile.dateOfBirth
                      ? formatDayMonthYear(profile.dateOfBirth)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>City / Country</dt>
                  <dd>{profile.location}</dd>
                </div>
              </dl>
            </section>
            <section className="instructor-profile-card">
              <div className="eyebrow">Professional information</div>
              <h2>Professional Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Specialization</dt>
                  <dd>{profile.specialization || '—'}</dd>
                </div>
                <div className="profile-bio">
                  <dt>Bio</dt>
                  <dd>{profile.bio || '—'}</dd>
                </div>
              </dl>
            </section>
            <section className="instructor-profile-card teaching-card">
              <div className="eyebrow">Institution-managed</div>
              <h2>Teaching Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Assigned Courses</dt>
                  <dd>
                    {profile.assignedCourses} course
                    {profile.assignedCourses === 1 ? '' : 's'}
                  </dd>
                </div>
                <div>
                  <dt>Total Students</dt>
                  <dd>
                    {profile.totalStudents} student
                    {profile.totalStudents === 1 ? '' : 's'}
                  </dd>
                </div>
                <div>
                  <dt>Active Courses</dt>
                  <dd>
                    {profile.activeCourses} active course
                    {profile.activeCourses === 1 ? '' : 's'}
                  </dd>
                </div>
              </dl>
              <p className="profile-readonly-note">
                Teaching assignments and student counts are managed by the institution.
              </p>
            </section>
            <section className="instructor-profile-card security-card">
              <div className="eyebrow">Account access</div>
              <h2>Account Security</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Email</dt>
                  <dd>{profile.email || '—'}</dd>
                </div>
                <div>
                  <dt>Password</dt>
                  <dd>••••••••••••</dd>
                </div>
              </dl>
              <button type="button" className="outline-button" onClick={() => setPassword(true)}>
                Change Password
              </button>
            </section>
          </div>
        </>
      ) : (
        <section className="instructor-profile-card profile-edit-card">
          <div className="eyebrow orange-text">Profile settings</div>
          <h2>Edit Profile</h2>
          <p className="profile-muted">
            Update your personal and professional information. Email is managed with your
            account sign-in and cannot be changed here.
          </p>
          <form onSubmit={onSave}>
            <div className="profile-photo-editor">
              <div className="instructor-avatar-large">
                {avatar.preview ? (
                  <img src={avatar.preview} alt="Profile preview" />
                ) : (
                  profile.initials
                )}
              </div>
              <div>
                <strong>Profile Picture</strong>
                <span>Preview only in this browser — photo upload is not saved yet.</span>
                <label className="outline-button upload-label" htmlFor="instructor-photo">
                  Upload new photo
                </label>
                <input
                  id="instructor-photo"
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={avatar.onFileChange}
                />
                {avatar.preview ? (
                  <button type="button" className="text-link" onClick={avatar.clear}>
                    Remove / Reset
                  </button>
                ) : null}
              </div>
            </div>
            <div className="course-form-grid profile-form-grid">
              <label>
                Full Name
                <input name="fullName" required defaultValue={profile.name} />
              </label>
              <label>
                Email Address
                <input readOnly defaultValue={profile.email} />
                <small>Email changes are not supported from this form.</small>
              </label>
              <label>
                Phone Number
                <input name="phone" defaultValue={profile.phone} />
              </label>
              <label>
                Date of Birth
                <input name="dateOfBirth" type="date" defaultValue={profile.dateOfBirth} />
              </label>
              <label>
                City / Country
                <input
                  name="cityCountry"
                  defaultValue={
                    profile.location === '—' ? '' : profile.location
                  }
                  placeholder="City, Country"
                />
              </label>
              <label>
                Specialization
                <input name="specialization" defaultValue={profile.specialization} />
              </label>
              <label className="full-field">
                Bio
                <textarea name="bio" defaultValue={profile.bio} rows={4} />
              </label>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="outline-button"
                disabled={pending}
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
              <button type="submit" className="button" disabled={pending}>
                {pending ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>
      )}

      {password ? (
        <Modal onClose={() => setPassword(false)} showClose>
          <div className="eyebrow orange-text">Account security</div>
          <h2>Change Password</h2>
          <p className="modal-muted">
            Password changes are not connected on this screen yet. Use your account recovery
            flow if you need to reset access.
          </p>
          <div className="modal-actions">
            <button type="button" className="button" onClick={() => setPassword(false)}>
              Close
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}

export function InstructorProfileSkeleton() {
  return (
    <section
      className="dashboard-content instructor-profile-page"
      aria-busy="true"
      aria-live="polite"
    >
      <PageHeader
        className="profile-title-row"
        eyebrow="Instructor account"
        title="My Profile"
        description="Manage your professional details and account preferences."
      />
      <div className="instructor-profile-hero">
        <div className="instructor-avatar-large ppc-skeleton" aria-hidden="true" />
        <div>
          <div className="ppc-skeleton ppc-skeleton-line ppc-skeleton-line-sm" />
          <div className="ppc-skeleton ppc-skeleton-line ppc-skeleton-line-xl" />
          <div className="ppc-skeleton ppc-skeleton-line ppc-skeleton-line-md" />
        </div>
      </div>
      <div className="instructor-profile-grid" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <section className="instructor-profile-card" key={i}>
            <div className="ppc-skeleton ppc-skeleton-line ppc-skeleton-line-sm" />
            <div className="ppc-skeleton ppc-skeleton-line ppc-skeleton-line-xl" />
            <div className="ppc-skeleton-dl">
              {Array.from({ length: 4 }, (_, j) => (
                <div key={j}>
                  <div className="ppc-skeleton ppc-skeleton-line ppc-skeleton-line-sm" />
                  <div className="ppc-skeleton ppc-skeleton-line" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  )
}
