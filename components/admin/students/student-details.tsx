'use client'

import { Award, Check } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { StudentFormModal } from '@/components/admin/students/student-form-modal'
import { Modal } from '@/components/shared/modal'
import { Notice } from '@/components/shared/notice'
import { StatusBadge } from '@/components/shared/status-badge'
import { getCourseName, studentCourseProgress } from '@/data/courses'
import { programTypeLabels } from '@/data/programs'
import { resolveProgramName } from '@/data/resolve'
import { getInitials } from '@/lib/format'
import type { Student } from '@/types'

export function AdminStudentDetails({ student }: { student: Student }) {
  const programName = resolveProgramName(student.programId)
  const [edit, setEdit] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [notice, setNotice] = useState(false)
  return (
    <>
      <section className="dashboard-content admin-student-details">
        <Link className="back-course-link" href="/admin/students">
          ← Back to Students
        </Link>
        <header className="admin-student-detail-header">
          <div className="admin-student-identity">
            <span className="student-avatar large">{getInitials(student.name)}</span>
            <div>
              <div className="eyebrow orange-text">Student profile</div>
              <h1>{student.name}</h1>
              <p>
                {student.id} · {student.email}
              </p>
              <StatusBadge status={student.status} />
            </div>
          </div>
          <div>
            <button className="outline-button" onClick={() => setEdit(true)}>
              Edit Student
            </button>
            <button className="button" onClick={() => setStatusOpen(true)}>
              Change Status
            </button>
          </div>
        </header>
        {notice && <Notice>Student updated successfully.</Notice>}
        <div className="admin-detail-grid">
          <div>
            <section className="admin-panel">
              <div className="eyebrow">Personal Information</div>
              <h2>Personal Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Full Name</dt>
                  <dd>{student.name}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{student.email}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{student.phone}</dd>
                </div>
                <div>
                  <dt>Date of Birth</dt>
                  <dd>14 April 2002</dd>
                </div>
                <div>
                  <dt>Gender</dt>
                  <dd>Female</dd>
                </div>
                <div>
                  <dt>City / Country</dt>
                  <dd>Nairobi, Kenya</dd>
                </div>
                <div>
                  <dt>Registration Date</dt>
                  <dd>{student.date}</dd>
                </div>
              </dl>
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Academic Information</div>
              <h2>Academic Information</h2>
              <dl className="profile-detail-list">
                <div>
                  <dt>Student ID</dt>
                  <dd>{student.id}</dd>
                </div>
                <div>
                  <dt>Program</dt>
                  <dd>{programName}</dd>
                </div>
                <div>
                  <dt>Program Type</dt>
                  <dd>{programTypeLabels[student.type]}</dd>
                </div>
                <div>
                  <dt>Academic Year</dt>
                  <dd>2026</dd>
                </div>
                <div>
                  <dt>Enrollment Status</dt>
                  <dd>{student.enrollment}</dd>
                </div>
                <div>
                  <dt>Enrollment Date</dt>
                  <dd>{student.date}</dd>
                </div>
              </dl>
            </section>
          </div>
          <aside>
            <section className="admin-panel">
              <div className="eyebrow">Enrollment Overview</div>
              <h2>{programName}</h2>
              <div className="enrollment-overview-grid">
                <div>
                  <span>Academic year</span>
                  <strong>Year 1</strong>
                </div>
                <div>
                  <span>Semester</span>
                  <strong>Semester 1</strong>
                </div>
                <div>
                  <span>Courses</span>
                  <strong>5</strong>
                </div>
                <div>
                  <span>Progress</span>
                  <strong>{student.progress}%</strong>
                </div>
              </div>
              <div className="progress">
                <span style={{ width: `${student.progress}%` }} />
              </div>
            </section>
            <section className="admin-panel">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Current courses</div>
                  <h2>Course Progress</h2>
                </div>
              </div>
              {studentCourseProgress.map((course) => (
                <div className="admin-course-progress" key={course.courseCode}>
                  <div>
                    <strong>{getCourseName(course.courseCode)}</strong>
                    <span>{course.courseCode}</span>
                  </div>
                  <b>{course.progress}%</b>
                  <div className="progress">
                    <span style={{ width: `${course.progress}%` }} />
                  </div>
                  <small>
                    {course.assignments} assignments · {course.assessment}
                  </small>
                </div>
              ))}
            </section>
            <section className="admin-panel">
              <div className="eyebrow">Recent activity</div>
              <h2>Student Activity</h2>
              <div className="admin-activity-list">
                <div className="admin-activity">
                  <span className="activity-dot">
                    <Check />
                  </span>
                  <div>
                    <strong>Completed lesson: Variables and Data Types</strong>
                    <span>Course progress updated</span>
                  </div>
                  <small>Today, 9:15 AM</small>
                </div>
                <div className="admin-activity">
                  <span className="activity-dot">
                    <Check />
                  </span>
                  <div>
                    <strong>Submitted Business Case Analysis</strong>
                    <span>Assignment submission</span>
                  </div>
                  <small>Yesterday</small>
                </div>
                <div className="admin-activity">
                  <span className="activity-dot">
                    <Award />
                  </span>
                  <div>
                    <strong>Completed Introduction to Programming</strong>
                    <span>Course enrollment</span>
                  </div>
                  <small>26 Sep 2026</small>
                </div>
              </div>
            </section>
          </aside>
        </div>
        {edit && (
          <StudentFormModal
            student={student}
            onClose={() => setEdit(false)}
            onSaved={() => {
              setEdit(false)
              setNotice(true)
            }}
          />
        )}
        {statusOpen && (
          <Modal onClose={() => setStatusOpen(false)}>
            <div className="eyebrow orange-text">Student status</div>
            <h2>Change student status?</h2>
            <p className="modal-muted">Choose a new account status for {student.name}.</p>
            <select defaultValue={student.status} aria-label="Student status">
              <option>Active</option>
              <option>Pending</option>
              <option>Suspended</option>
              <option>Completed</option>
            </select>
            <div className="modal-actions">
              <button className="outline-button" onClick={() => setStatusOpen(false)}>
                Cancel
              </button>
              <button className="button" onClick={() => setStatusOpen(false)}>
                Confirm Status
              </button>
            </div>
          </Modal>
        )}
      </section>
    </>
  )
}
