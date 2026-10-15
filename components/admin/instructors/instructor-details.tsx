'use client'

import { ArrowRight, BookOpen, Check } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { AssignCourseModal } from '@/components/admin/instructors/assign-course-modal'
import { InstructorFormModal } from '@/components/admin/instructors/instructor-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatusBadge } from '@/components/shared/status-badge'
import { instructorAssignedCourses } from '@/data/instructors'
import { getStructureCourseName } from '@/data/programs'
import { resolveProgramName } from '@/data/resolve'
import { updateInstructorIdentity } from '@/lib/admin/identity-actions'
import { buildInstructorIdentityFormData } from '@/lib/admin/identity-form'
import { getInitials } from '@/lib/format'
import type { Instructor } from '@/types'

export function AdminInstructorDetails({ instructor }: { instructor: Instructor }) {
  const router = useRouter()
  const [edit, setEdit] = useState(false)
  const [assign, setAssign] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [statusValue, setStatusValue] = useState(instructor.status)
  const [statusError, setStatusError] = useState('')
  const [notice, setNotice] = useState('')
  const [statusPending, startStatusTransition] = useTransition()

  function confirmStatusChange() {
    setStatusError('')
    startStatusTransition(async () => {
      const result = await updateInstructorIdentity(
        buildInstructorIdentityFormData({
          instructorNumber: instructor.id,
          fullName: instructor.name,
          phone: instructor.phone,
          city: instructor.city,
          dateOfBirth: instructor.dateOfBirth,
          specialization: instructor.specialization,
          bio: instructor.bio,
          accountStatus: statusValue,
        }),
      )
      if (!result.ok) {
        setStatusError(result.message)
        return
      }
      setStatusOpen(false)
      setNotice(result.message)
      router.refresh()
    })
  }

  return (
    <>
      <section className="dashboard-content admin-instructor-details">
        <Link className="back-course-link" href="/admin/instructors">
          ← Back to Instructors
        </Link>
        <header className="admin-student-detail-header">
          <div className="admin-student-identity">
            <span className="student-avatar large">{getInitials(instructor.name)}</span>
            <div>
              <div className="eyebrow orange-text">Instructor profile</div>
              <h1>{instructor.name}</h1>
              <p>
                {instructor.id} · {instructor.title} · {instructor.department}
              </p>
              <StatusBadge status={instructor.status} />
            </div>
          </div>
          <div>
            <button className="outline-button" onClick={() => setEdit(true)}>
              Edit Instructor
            </button>
            <button
              className="outline-button"
              onClick={() => {
                setStatusValue(instructor.status)
                setStatusError('')
                setStatusOpen(true)
              }}
            >
              Change Status
            </button>
            <button className="button" onClick={() => setAssign(true)}>
              Assign Course
            </button>
          </div>
        </header>
        {notice && <Notice>{notice}</Notice>}
        <div className="admin-detail-grid">
          <div>
            <section className="admin-panel">
              <div className="eyebrow">Personal Information</div>
              <h2>Personal Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Full Name</dt>
                  <dd>{instructor.name}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{instructor.email}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{instructor.phone}</dd>
                </div>
                <div>
                  <dt>City / Country</dt>
                  <dd>{instructor.city || '—'}</dd>
                </div>
              </dl>
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Professional Information</div>
              <h2>Professional Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Instructor ID</dt>
                  <dd>{instructor.id}</dd>
                </div>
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
                  <dd>{instructor.specialization || '—'}</dd>
                </div>
              </dl>
              <p className="panel-muted">Course assignments are not loaded in this phase.</p>
            </section>
          </div>
          <aside>
            <section className="admin-panel">
              <div className="eyebrow">Teaching Overview</div>
              <h2>Teaching Summary</h2>
              <div className="enrollment-overview-grid">
                <div>
                  <span>Assigned courses</span>
                  <strong>{instructor.courses}</strong>
                </div>
                <div>
                  <span>Total students</span>
                  <strong>{instructor.students}</strong>
                </div>
                <div>
                  <span>Active courses</span>
                  <strong>{instructor.courses}</strong>
                </div>
                <div>
                  <span>Completed courses</span>
                  <strong>—</strong>
                </div>
              </div>
            </section>
            <section className="admin-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Assigned courses</div>
                  <h2>Current Courses</h2>
                </div>
                <button className="text-link" onClick={() => setAssign(true)}>
                  Assign <ArrowRight />
                </button>
              </div>
              {instructor.courses ? (
                instructorAssignedCourses.map((course) => (
                  <div className="admin-assigned-course" key={course.courseCode}>
                    <div>
                      <strong>{getStructureCourseName(course.courseCode)}</strong>
                      <span>
                        {course.courseCode} · {resolveProgramName(course.programId)}
                      </span>
                      <small>
                        {course.placement} · {course.students} Students · {course.status}
                      </small>
                    </div>
                    <div>
                      <button className="text-link">View Course</button>
                      <button className="text-link" onClick={() => setNotice('Course assignment removed in prototype.')}>
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="managed-student-empty compact">
                  <BookOpen />
                  <h2>No courses assigned</h2>
                  <p>Assign a course to this instructor.</p>
                  <button className="button" onClick={() => setAssign(true)}>
                    Assign Course
                  </button>
                </div>
              )}
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Instructor activity</div>
              <h2>Recent Activity</h2>
              <div className="admin-activity-list">
                {[
                  'Course assigned · Programming Fundamentals',
                  'Lesson published · Variables and Data Types',
                  'Assignment created · Business Case Analysis',
                  'Grade submitted · Module 1 Quiz',
                  'Live class scheduled · Introduction to Programming',
                ].map((activity, index) => (
                  <div className="admin-activity" key={activity}>
                    <span className="activity-dot">
                      <Check />
                    </span>
                    <div>
                      <strong>{activity}</strong>
                      <span>Administrative activity</span>
                    </div>
                    <small>{index === 0 ? 'Today' : `${index + 1} days ago`}</small>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
        {edit && (
          <InstructorFormModal
            instructor={instructor}
            onClose={() => setEdit(false)}
            onSaved={(save) => {
              setEdit(false)
              if (save.kind === 'updated') setNotice(save.result.message)
            }}
          />
        )}
        {assign && (
          <AssignCourseModal
            instructor={instructor.name}
            onClose={() => setAssign(false)}
            onSaved={() => {
              setAssign(false)
              setNotice('Course assigned successfully.')
            }}
          />
        )}
        {statusOpen && (
          <Modal onClose={statusPending ? () => undefined : () => setStatusOpen(false)} showClose={!statusPending}>
            <div className="eyebrow orange-text">Instructor status</div>
            <h2>Change instructor status?</h2>
            <p className="modal-muted">
              Updates account status for {instructor.name} through the same persisted identity update path as Edit
              Instructor.
            </p>
            {statusError ? (
              <Notice tone="error" className="provision-form-notice">
                {statusError}
              </Notice>
            ) : null}
            <select
              value={statusValue}
              onChange={(event) => setStatusValue(event.target.value as Instructor['status'])}
              aria-label="Instructor status"
              disabled={statusPending}
            >
              <option>Active</option>
              <option>Pending</option>
              <option>Suspended</option>
            </select>
            <div className="modal-actions">
              <button
                className="outline-button"
                onClick={() => setStatusOpen(false)}
                disabled={statusPending}
              >
                Cancel
              </button>
              <button
                className="button"
                onClick={confirmStatusChange}
                disabled={statusPending}
                aria-busy={statusPending}
              >
                {statusPending ? 'Saving…' : 'Confirm Status'}
              </button>
            </div>
          </Modal>
        )}
      </section>
    </>
  )
}
