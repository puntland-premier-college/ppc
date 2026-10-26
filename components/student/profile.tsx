'use client'

import { Pencil, Save, Upload } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'

import { Notice } from '@/components/shared/notice'
import { PageHeader } from '@/components/shared/page-header'
import { resolveProgramName } from '@/data/resolve'
import { currentStudent as student } from '@/data/students'
import { useImagePreview } from '@/hooks/use-image-preview'

const programName = resolveProgramName(student.programId)

export function StudentProfileView({
  displayName,
  email,
  initials,
}: {
  displayName?: string | null
  email?: string | null
  initials?: string | null
}) {
  const sessionName = displayName?.trim() || student.name
  const sessionEmail = email?.trim() || student.email
  const sessionInitials = initials?.trim() || student.initials

  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [name, setName] = useState(sessionName)
  const [phone, setPhone] = useState(student.phone)
  const [dob, setDob] = useState(student.dateOfBirth)
  const [location, setLocation] = useState(student.location)
  const avatar = useImagePreview()
  const [error, setError] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Please enter your full name.')
      return
    }
    setError('')
    setEditing(false)
    setSaved(true)
  }

  return (
    <section className="dashboard-content profile-page">
      <PageHeader
        className="page-title-row profile-title"
        eyebrow="Student account"
        title="My Profile"
        description="Review your account details. Editable fields below are local sample data until profile persistence is connected."
      >
        <button
          type="button"
          className="button button-small"
          onClick={() => {
            setEditing(true)
            setSaved(false)
          }}
        >
          <Pencil /> Edit Profile
        </button>
      </PageHeader>
      {saved && (
        <Notice>
          Profile changes were updated in this browser session only. They were not saved to the database.
        </Notice>
      )}
      {!editing ? (
        <>
          <section className="profile-hero-card">
            <div className="profile-avatar-large">
              {avatar.preview ? <img src={avatar.preview} alt={`${name} profile`} /> : sessionInitials}
            </div>
            <div className="profile-hero-copy">
              <div className="profile-status">Active student</div>
              <h2>{name}</h2>
              <p>Student ID: {student.id}</p>
              <span>{programName}</span>
            </div>
          </section>
          <div className="profile-columns">
            <section className="profile-card">
              <div className="profile-card-heading">
                <div>
                  <div className="eyebrow">Personal details</div>
                  <h2>Personal information</h2>
                </div>
                <button type="button" className="text-link" onClick={() => setEditing(true)}>
                  Edit <Pencil />
                </button>
              </div>
              <div className="profile-fields">
                <div>
                  <span>Full name</span>
                  <strong>{name}</strong>
                </div>
                <div>
                  <span>Email address</span>
                  <strong>{sessionEmail}</strong>
                </div>
                <div>
                  <span>Phone number</span>
                  <strong>{phone}</strong>
                </div>
                <div>
                  <span>Date of birth</span>
                  <strong>{dob}</strong>
                </div>
                <div>
                  <span>Country / city</span>
                  <strong>{location}</strong>
                </div>
              </div>
            </section>
            <section className="profile-card">
              <div className="profile-card-heading">
                <div>
                  <div className="eyebrow">Academic record</div>
                  <h2>Academic information</h2>
                </div>
                <span className="read-only-badge">Sample data</span>
              </div>
              <div className="profile-fields">
                <div>
                  <span>Student ID</span>
                  <strong>{student.id}</strong>
                </div>
                <div>
                  <span>Enrolled program</span>
                  <strong>{programName}</strong>
                </div>
                <div>
                  <span>Department</span>
                  <strong>{student.department}</strong>
                </div>
                <div>
                  <span>Academic year</span>
                  <strong>{student.academicYear}</strong>
                </div>
                <div>
                  <span>Enrollment status</span>
                  <strong>
                    <span className="inline-status">Active</span>
                  </strong>
                </div>
              </div>
            </section>
          </div>
        </>
      ) : (
        <form className="profile-edit-card" onSubmit={submit}>
          <div className="profile-card-heading">
            <div>
              <div className="eyebrow">Update your details</div>
              <h2>Edit profile</h2>
            </div>
            <span className="read-only-badge">Local session only</span>
          </div>
          <div className="edit-avatar-row">
            <div className="profile-avatar-large">
              {avatar.preview ? <img src={avatar.preview} alt="Selected profile preview" /> : sessionInitials}
            </div>
            <div>
              <label className="upload-label" htmlFor="profile-picture">
                <Upload /> Choose profile picture
              </label>
              <input id="profile-picture" type="file" accept="image/*" onChange={avatar.onFileChange} />
              <small>Image selection is ready for future storage integration.</small>
              {avatar.preview && (
                <button type="button" className="remove-photo" onClick={avatar.clear}>
                  Remove photo
                </button>
              )}
            </div>
          </div>
          <div className="edit-form-grid">
            <label>
              Full name
              <input value={name} onChange={(event) => setName(event.target.value)} required aria-invalid={Boolean(error)} />
              {error && <small className="field-error">{error}</small>}
            </label>
            <label>
              Email address
              <input value={sessionEmail} readOnly />
              <small>Email changes may require account verification.</small>
            </label>
            <label>
              Phone number
              <input value={phone} onChange={(event) => setPhone(event.target.value)} />
            </label>
            <label>
              Date of birth
              <input type="date" value={dob} onChange={(event) => setDob(event.target.value)} />
            </label>
            <label>
              Country / city
              <input value={location} onChange={(event) => setLocation(event.target.value)} />
            </label>
          </div>
          <div className="read-only-fields">
            <div>
              <span>Student ID</span>
              <strong>{student.id}</strong>
            </div>
            <div>
              <span>Program / department</span>
              <strong>
                {programName} · {student.department}
              </strong>
            </div>
            <div>
              <span>Enrollment status</span>
              <strong>Active student</strong>
            </div>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="outline-button"
              onClick={() => {
                setEditing(false)
                setError('')
              }}
            >
              Cancel
            </button>
            <button type="submit" className="button">
              <Save /> Save Changes
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
