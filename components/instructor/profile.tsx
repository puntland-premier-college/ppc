'use client'

import { Pencil } from 'lucide-react'
import { useState } from 'react'

import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { currentInstructor as instructor } from '@/data/instructors'
import { useImagePreview } from '@/hooks/use-image-preview'
import { formatDayMonthYear } from '@/lib/format'

export function InstructorProfileView() {
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [password, setPassword] = useState(false)
  const avatar = useImagePreview()
  return (
    <>
      <section className="dashboard-content instructor-profile-page">
        <PageHeader
          className="profile-title-row"
          eyebrow="Instructor account"
          title="My Profile"
          description="Manage your professional details and account preferences."
        >
          <button
            className="button"
            onClick={() => {
              setEditing(true)
              setSaved(false)
            }}
          >
            <Pencil /> Edit Profile
          </button>
        </PageHeader>
        {saved && <Notice>Profile updated successfully.</Notice>}
        {!editing ? (
          <>
            <section className="instructor-profile-hero">
              <div className="instructor-avatar-large">
                {avatar.preview ? <img src={avatar.preview} alt={`${instructor.name} profile`} /> : instructor.initials}
              </div>
              <div>
                <div className="eyebrow">{instructor.title}</div>
                <h2>{instructor.name}</h2>
                <p>Instructor ID: {instructor.id}</p>
                <span className="account-status active">Active</span>
              </div>
            </section>
            <div className="instructor-profile-grid">
              <section className="instructor-profile-card">
                <div className="eyebrow">Personal information</div>
                <h2>Personal Information</h2>
                <dl className="profile-detail-list">
                  <div>
                    <dt>Full Name</dt>
                    <dd>{instructor.name}</dd>
                  </div>
                  <div>
                    <dt>Email Address</dt>
                    <dd>{instructor.email}</dd>
                  </div>
                  <div>
                    <dt>Phone Number</dt>
                    <dd>{instructor.phone}</dd>
                  </div>
                  <div>
                    <dt>Date of Birth</dt>
                    <dd>{formatDayMonthYear(instructor.dateOfBirth)}</dd>
                  </div>
                  <div>
                    <dt>City / Country</dt>
                    <dd>{instructor.location}</dd>
                  </div>
                </dl>
              </section>
              <section className="instructor-profile-card">
                <div className="eyebrow">Professional information</div>
                <h2>Professional Information</h2>
                <dl className="profile-detail-list">
                  <div>
                    <dt>Professional Title</dt>
                    <dd>{instructor.title}</dd>
                  </div>
                  <div>
                    <dt>Department</dt>
                    <dd>{instructor.department}</dd>
                  </div>
                  <div>
                    <dt>Specialization</dt>
                    <dd>{instructor.specialization}</dd>
                  </div>
                  <div>
                    <dt>Years of Experience</dt>
                    <dd>{instructor.experience} years</dd>
                  </div>
                  <div className="profile-bio">
                    <dt>Bio</dt>
                    <dd>{instructor.bio}</dd>
                  </div>
                </dl>
              </section>
              <section className="instructor-profile-card teaching-card">
                <div className="eyebrow">Institution-managed</div>
                <h2>Teaching Information</h2>
                <dl className="profile-detail-list">
                  <div>
                    <dt>Assigned Courses</dt>
                    <dd>4 courses</dd>
                  </div>
                  <div>
                    <dt>Total Students</dt>
                    <dd>125 students</dd>
                  </div>
                  <div>
                    <dt>Active Courses</dt>
                    <dd>4 active courses</dd>
                  </div>
                  <div>
                    <dt>Academic Department</dt>
                    <dd>{instructor.department}</dd>
                  </div>
                </dl>
                <p className="profile-readonly-note">Teaching assignments and student counts are managed by the institution.</p>
              </section>
              <section className="instructor-profile-card security-card">
                <div className="eyebrow">Account access</div>
                <h2>Account Security</h2>
                <dl className="profile-detail-list">
                  <div>
                    <dt>Email</dt>
                    <dd>{instructor.email}</dd>
                  </div>
                  <div>
                    <dt>Password</dt>
                    <dd>••••••••••••</dd>
                  </div>
                  <div>
                    <dt>Last login</dt>
                    <dd>{instructor.lastLogin}</dd>
                  </div>
                </dl>
                <button className="outline-button" onClick={() => setPassword(true)}>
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
              Update your personal and professional information. Email changes may require account verification.
            </p>
            <div className="profile-photo-editor">
              <div className="instructor-avatar-large">
                {avatar.preview ? <img src={avatar.preview} alt="Profile preview" /> : instructor.initials}
              </div>
              <div>
                <strong>Profile Picture</strong>
                <span>JPG or PNG, up to 5 MB</span>
                <label className="outline-button upload-label" htmlFor="instructor-photo">
                  Upload new photo
                </label>
                <input id="instructor-photo" type="file" accept="image/png,image/jpeg" onChange={avatar.onFileChange} />
                {avatar.preview && (
                  <button className="text-link" onClick={avatar.clear}>
                    Remove / Reset
                  </button>
                )}
              </div>
            </div>
            <div className="course-form-grid profile-form-grid">
              <label>
                Full Name
                <input required defaultValue={instructor.name} />
              </label>
              <label>
                Email Address
                <input readOnly defaultValue={instructor.email} />
                <small>Email changes may require account verification.</small>
              </label>
              <label>
                Phone Number
                <input required defaultValue={instructor.phone} />
              </label>
              <label>
                Date of Birth
                <input type="date" defaultValue={instructor.dateOfBirth} />
              </label>
              <label>
                City / Country
                <input defaultValue={instructor.location} />
              </label>
              <label>
                Professional Title
                <input required defaultValue={instructor.title} />
              </label>
              <label>
                Specialization
                <input defaultValue={instructor.specialization} />
              </label>
              <label>
                Years of Experience
                <input type="number" defaultValue={instructor.experience} min="0" />
              </label>
              <label className="full-field">
                Bio
                <textarea defaultValue={instructor.bio} />
              </label>
            </div>
            <div className="modal-actions">
              <button className="outline-button" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button
                className="button"
                onClick={() => {
                  setEditing(false)
                  setSaved(true)
                }}
              >
                Save Changes
              </button>
            </div>
          </section>
        )}
        {password && (
          <Modal onClose={() => setPassword(false)} showClose>
            <div className="eyebrow orange-text">Account security</div>
            <h2>Change Password</h2>
            <p className="modal-muted">Prototype form only. No real authentication changes are made.</p>
            <div className="course-form-grid">
              <label className="full-field">
                Current Password
                <input type="password" />
              </label>
              <label>
                New Password
                <input type="password" />
              </label>
              <label>
                Confirm Password
                <input type="password" />
              </label>
            </div>
            <div className="modal-actions">
              <button className="outline-button" onClick={() => setPassword(false)}>
                Cancel
              </button>
              <button className="button" onClick={() => setPassword(false)}>
                Update Password
              </button>
            </div>
          </Modal>
        )}
      </section>
    </>
  )
}
