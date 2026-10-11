'use client'

import { Check } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import { getCourseName, studentCourseProgress } from '@/data/courses'
import { resolveRosterStudent } from '@/data/resolve'
import { getInitials, toStatusClass } from '@/lib/format'
import type { RosterStudent } from '@/types'

export function InstructorStudentDetails({ student }: { student: RosterStudent }) {
  const roster = resolveRosterStudent(student)
  const [openModules, setOpenModules] = useState<number[]>([1, 2])
  const [tab, setTab] = useState('Overview')
  return (
    <>
      <section className="dashboard-content student-details-page">
        <Link className="back-course-link" href="/instructor/students">
          ← Back to Students
        </Link>
        <header className="student-detail-header">
          <div className="student-detail-identity">
            <span className="student-avatar large">{getInitials(roster.name)}</span>
            <div>
              <div className="eyebrow orange-text">Student profile</div>
              <h1>{roster.name}</h1>
              <p>
                {student.id} · {roster.programName}
              </p>
            </div>
            <span className={`student-status ${toStatusClass(student.status)}`}>
              {student.status === 'Active' ? 'Active enrollment' : student.status}
            </span>
          </div>
          <div className="student-detail-actions">
            <button className="outline-button" onClick={() => setTab('Assignments')}>
              View Assignments
            </button>
            <button className="button" onClick={() => setTab('Grades')}>
              View Grades
            </button>
          </div>
        </header>
        <nav className="student-tabs" aria-label="Student record sections">
          {['Overview', 'Course Progress', 'Assignments', 'Grades'].map((item) => (
            <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)} aria-pressed={tab === item}>
              {item}
            </button>
          ))}
        </nav>
        {tab === 'Overview' || tab === 'Course Progress' ? (
          <>
            <div className="student-overview-stats">
              <div>
                <span>Overall Course Progress</span>
                <strong>{student.progress}%</strong>
                <div className="progress">
                  <span style={{ width: `${student.progress}%` }} />
                </div>
              </div>
              <div>
                <span>Lessons Completed</span>
                <strong>57 / 100</strong>
                <small>In progress</small>
              </div>
              <div>
                <span>Assignments Completed</span>
                <strong>8 / 10</strong>
                <small>2 pending</small>
              </div>
              <div>
                <span>Assessments Completed</span>
                <strong>6 / 8</strong>
                <small>On track</small>
              </div>
              <div>
                <span>Live Classes Attended</span>
                <strong>7 / 8</strong>
                <small>88% attendance</small>
              </div>
            </div>
            <div className="student-detail-grid">
              <div>
                <section className="student-panel">
                  <div className="section-heading">
                    <div>
                      <div className="eyebrow">Enrolled courses</div>
                      <h2>Course Progress</h2>
                    </div>
                    <span className="results-count">4 courses</span>
                  </div>
                  <div className="course-progress-list">
                    {studentCourseProgress.map((item) => (
                      <div className="course-progress-row" key={item.courseCode}>
                        <div className="course-progress-head">
                          <strong>{getCourseName(item.courseCode)}</strong>
                          <b>{item.progress}%</b>
                        </div>
                        <div className="progress">
                          <span style={{ width: `${item.progress}%` }} />
                        </div>
                        <div className="course-progress-meta">
                          <span>
                            {item.lessons} lessons · {item.assignments} assignments
                          </span>
                          <span>Last activity {item.activity}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="student-panel">
                  <div className="section-heading">
                    <div>
                      <div className="eyebrow">Lesson progress</div>
                      <h2>{roster.courseName}</h2>
                    </div>
                    <span className="results-count">{student.progress}% complete</span>
                  </div>
                  <div className="lesson-progress-list">
                    {[
                      {
                        title: 'Module 1 — Introduction',
                        done: '4 / 4 lessons',
                        state: 'Completed',
                        lessons: ['What is Programming?', 'Programming Concepts'],
                      },
                      {
                        title: 'Module 2 — Variables',
                        done: '3 / 5 lessons',
                        state: 'In Progress',
                        lessons: ['Understanding Variables', 'Data Types in Practice'],
                      },
                      {
                        title: 'Module 3 — Control Flow',
                        done: '2 / 6 lessons',
                        state: 'In Progress',
                        lessons: ['Conditional Statements', 'Loops and Iteration'],
                      },
                    ].map((module, index) => (
                      <div className="lesson-progress-module" key={module.title}>
                        <button
                          aria-expanded={openModules.includes(index)}
                          onClick={() =>
                            setOpenModules((current) =>
                              current.includes(index) ? current.filter((item) => item !== index) : [...current, index],
                            )
                          }
                        >
                          <span>{openModules.includes(index) ? '⌄' : '›'}</span>
                          <strong>{module.title}</strong>
                          <span>{module.done}</span>
                          <em className={toStatusClass(module.state)}>{module.state}</em>
                        </button>
                        {openModules.includes(index) && (
                          <div>
                            {module.lessons.map((lesson) => (
                              <span key={lesson}>
                                <Check /> {lesson}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>
              <aside>
                <section className="student-panel">
                  <div className="eyebrow">Assessment performance</div>
                  <h2>Academic performance</h2>
                  <div className="performance-list">
                    <span>
                      Assignments completed <b>8</b>
                    </span>
                    <span>
                      Assignments pending <b>2</b>
                    </span>
                    <span>
                      Average assignment score <b>84%</b>
                    </span>
                    <span>
                      Quizzes completed <b>5</b>
                    </span>
                    <span>
                      Average quiz score <b>78%</b>
                    </span>
                    <span>
                      Exams completed <b>1</b>
                    </span>
                  </div>
                </section>
                <section className="student-panel">
                  <div className="eyebrow">Recent activity</div>
                  <h2>Activity</h2>
                  <div className="activity-list">
                    <span>
                      <i />
                      <b>Completed “Variables and Data Types”</b>
                      <small>Today, 9:15 AM</small>
                    </span>
                    <span>
                      <i />
                      <b>Submitted “Business Case Analysis”</b>
                      <small>Yesterday, 3:20 PM</small>
                    </span>
                    <span>
                      <i />
                      <b>Joined “Introduction to Programming” live class</b>
                      <small>26 Sep 2026</small>
                    </span>
                    <span>
                      <i />
                      <b>Completed Module 1 quiz</b>
                      <small>24 Sep 2026</small>
                    </span>
                  </div>
                </section>
              </aside>
            </div>
          </>
        ) : (
          <section className="student-panel student-tab-placeholder">
            <h2>{tab}</h2>
            <p>Student {tab.toLowerCase()} records are ready to connect to your academic data source.</p>
          </section>
        )}
      </section>
    </>
  )
}
