import { ArrowRight, BookOpen, CalendarDays, ClipboardCheck, Users, Video } from 'lucide-react'
import Link from 'next/link'

import { NavButton } from '@/components/shared/nav-button'
import { pendingGrading } from '@/data/assessments'
import { teachingCourses } from '@/data/courses'
import { getPortalSession } from '@/lib/auth/access'
import { resolveCourseName, resolveProgramName } from '@/data/resolve'
import { instructorUpcomingClasses } from '@/data/schedule'

export async function InstructorDashboard() {
  const session = await getPortalSession()
  const firstName = session?.displayName.split(/\s+/)[0] || 'there'
  return (
    <>
      <section className="dashboard-content instructor-content">
        <div className="instructor-welcome">
          <div>
            <div className="eyebrow orange-text">Instructor overview</div>
            <h1>Good morning, {firstName}.</h1>
            <p>Here&apos;s an overview of your teaching activity.</p>
          </div>
          <div className="instructor-date">Tuesday, 29 September 2026</div>
        </div>
        <div className="instructor-stat-grid">
          <div className="instructor-stat">
            <span className="stat-icon navy">
              <BookOpen />
            </span>
            <div>
              <strong>4</strong>
              <span>My courses</span>
            </div>
            <small>All active this term</small>
          </div>
          <div className="instructor-stat">
            <span className="stat-icon blue">
              <Users />
            </span>
            <div>
              <strong>197</strong>
              <span>Total students</span>
            </div>
            <small>Across all courses</small>
          </div>
          <div className="instructor-stat">
            <span className="stat-icon orange">
              <ClipboardCheck />
            </span>
            <div>
              <strong>25</strong>
              <span>Pending assignments</span>
            </div>
            <small>Needs your attention</small>
          </div>
          <div className="instructor-stat">
            <span className="stat-icon gold">
              <Video />
            </span>
            <div>
              <strong>3</strong>
              <span>Upcoming classes</span>
            </div>
            <small>Next 7 days</small>
          </div>
        </div>
        <div className="instructor-layout">
          <div className="instructor-primary">
            <section className="dashboard-section instructor-section">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Teaching activity</div>
                  <h2>My Courses</h2>
                </div>
                <Link className="text-link" href="/instructor/courses">
                  View all <ArrowRight />
                </Link>
              </div>
              <div className="instructor-course-grid">
                {teachingCourses.map((course) => (
                  <article className="instructor-course-card" key={course.code}>
                    <div className={`instructor-course-top ${course.accent}`}>
                      <span>{course.code}</span>
                      <span className="instructor-status">{course.status}</span>
                    </div>
                    <div className="instructor-course-body">
                      <div className="eyebrow">{resolveProgramName(course.programId)}</div>
                      <h3>{course.name}</h3>
                      <div className="instructor-course-meta">
                        <span>
                          <Users /> {course.students} students
                        </span>
                        <span>
                          <BookOpen /> {course.lessons} lessons
                        </span>
                      </div>
                      <div className="completion-label">
                        <span>Content completion</span>
                        <strong>{course.completion}%</strong>
                      </div>
                      <div className="progress">
                        <span style={{ width: `${course.completion}%` }} />
                      </div>
                      <NavButton className="outline-button course-manage" href={`/instructor/courses/${course.code}`}>
                        Manage Course <ArrowRight />
                      </NavButton>
                    </div>
                  </article>
                ))}
              </div>
            </section>
            <section className="dashboard-section instructor-section">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Requires attention</div>
                  <h2>Pending Work</h2>
                </div>
                <span className="results-count">25 submissions</span>
              </div>
              <div className="pending-list">
                {pendingGrading.map((item) => (
                  <div className="pending-item" key={item.activity}>
                    <span className="pending-mark">
                      <ClipboardCheck />
                    </span>
                    <div>
                      <strong>{item.activity}</strong>
                      <span>
                        {resolveCourseName(item.courseCode)} · {item.due}
                      </span>
                    </div>
                    <b>{item.pending}</b>
                    <Link className="text-link" href={`/instructor/assignments/${item.assignmentId}`}>
                      Review <ArrowRight />
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <aside className="instructor-secondary">
            <section className="dashboard-section instructor-section upcoming-classes">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Your schedule</div>
                  <h2>Upcoming Classes</h2>
                </div>
                <CalendarDays />
              </div>
              <div className="class-list">
                {instructorUpcomingClasses.map((item) => (
                  <div className="instructor-class" key={item.liveClassId}>
                    <div className="class-time">
                      <strong>{item.date.split(' · ')[0]}</strong>
                      <span>{item.date.split(' · ')[1]}</span>
                    </div>
                    <div>
                      <strong>{item.title}</strong>
                      <span>{resolveCourseName(item.courseCode)}</span>
                      <small>
                        <Users /> {item.students} students
                      </small>
                    </div>
                    <NavButton className="outline-button" href={`/instructor/live-classes/${item.liveClassId}`}>
                      {item.action}
                    </NavButton>
                  </div>
                ))}
              </div>
            </section>
            <section className="dashboard-section instructor-section progress-section">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Student activity</div>
                  <h2>Student Progress</h2>
                </div>
                <Users />
              </div>
              <div className="progress-metric">
                <div>
                  <span>Average course completion</span>
                  <strong>72%</strong>
                </div>
                <div className="progress">
                  <span style={{ width: '72%' }} />
                </div>
              </div>
              <div className="progress-metric">
                <div>
                  <span>Active students this week</span>
                  <strong>164 / 197</strong>
                </div>
                <div className="progress">
                  <span style={{ width: '83%' }} />
                </div>
              </div>
              <div className="student-callout">
                <strong>18 students</strong>
                <span>may be falling behind across 3 courses.</span>
                <Link className="text-link" href="/instructor/students">
                  View students <ArrowRight />
                </Link>
              </div>
            </section>
          </aside>
        </div>
      </section>
    </>
  )
}
