'use client'

import { ArrowRight, BookOpen, Check } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { AssignCourseModal } from '@/components/admin/instructors/assign-course-modal'
import { InstructorFormModal } from '@/components/admin/instructors/instructor-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatusBadge } from '@/components/shared/status-badge'
import { instructorAssignedCourses } from '@/data/instructors'
import { getStructureCourseName } from '@/data/programs'
import { resolveProgramName } from '@/data/resolve'
import { getInitials } from '@/lib/format'
import type { Instructor } from '@/types'

export function AdminInstructorDetails({ instructor }: { instructor: Instructor }) {
  const [edit, setEdit] = useState(false)
  const [assign, setAssign] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [notice, setNotice] = useState('')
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
            <button className="outline-button" onClick={() => setStatusOpen(true)}>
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
                  <dt>Date of Birth</dt>
                  <dd>14 March 1988</dd>
                </div>
                <div>
                  <dt>City / Country</dt>
                  <dd>{instructor.city}</dd>
                </div>
                <div>
                  <dt>Account created</dt>
                  <dd>12 January 2026</dd>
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
                  <dd>{instructor.specialization}</dd>
                </div>
                <div>
                  <dt>Experience</dt>
                  <dd>{instructor.experience} years</dd>
                </div>
                <div className="profile-bio">
                  <dt>Bio</dt>
                  <dd>Passionate educator helping students build practical skills through applied learning.</dd>
                </div>
              </dl>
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
                  <strong>6</strong>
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
            onSaved={() => {
              setEdit(false)
              setNotice('Instructor updated successfully.')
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
          <Modal onClose={() => setStatusOpen(false)}>
            <div className="eyebrow orange-text">Instructor status</div>
            <h2>Change instructor status?</h2>
            <p className="modal-muted">Choose a new account status for {instructor.name}.</p>
            <select defaultValue={instructor.status} aria-label="Instructor status">
              <option>Active</option>
              <option>Pending</option>
              <option>Suspended</option>
            </select>
            <div className="modal-actions">
              <button className="outline-button" onClick={() => setStatusOpen(false)}>
                Cancel
              </button>
              <button
                className="button"
                onClick={() => {
                  setStatusOpen(false)
                  setNotice('Instructor status updated in prototype.')
                }}
              >
                Confirm Status
              </button>
            </div>
          </Modal>
        )}
      </section>
    </>
  )
}
