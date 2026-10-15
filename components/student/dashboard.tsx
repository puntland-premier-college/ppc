import { ArrowRight, BookOpen, Check, Clock3, PlayCircle, Sparkles } from 'lucide-react'
import Link from 'next/link'

import { studentPrograms } from '@/data/students'
import { getPortalSession } from '@/lib/auth/access'

const programsInProgress = studentPrograms.filter((program) => program.status === 'In progress')

export async function StudentDashboard() {
  const session = await getPortalSession()
  const firstName = session?.displayName.split(/\s+/)[0] || 'there'
  return (
    <>
      <section className="dashboard-content">
        <div className="welcome">
          <div>
            <div className="eyebrow orange-text">Thursday, 24 September 2026</div>
            <h1>Good morning, {firstName}.</h1>
            <p>Keep the momentum going. You&apos;re making great progress.</p>
          </div>
          <div className="streak">
            <Sparkles />
            <strong>12 day</strong>
            <span>learning streak</span>
          </div>
        </div>
        <div className="dashboard-grid">
          <section className="dashboard-section span-two">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Your learning</div>
                <h2>Continue where you left off</h2>
              </div>
              <Link className="text-link" href="/student/programs">
                View all <ArrowRight />
              </Link>
            </div>
            <div className="enrolled-grid">
              {programsInProgress.map((item) => (
                <article className="learning-card" key={item.title}>
                  <div className="learning-card-top">
                    <span className="course-icon">
                      <BookOpen />
                    </span>
                    <span className="pill">In progress</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.label}</p>
                  <div className="progress-row">
                    <div className="progress">
                      <span style={{ width: `${item.progress}%` }} />
                    </div>
                    <strong>{item.progress}%</strong>
                  </div>
                  <div className="next-lesson">
                    <span>Next lesson</span>
                    <strong>{item.next}</strong>
                    <button className="play-button" aria-label={`Continue ${item.title}`}>
                      <PlayCircle />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <section className="dashboard-section">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Schedule</div>
                <h2>Upcoming classes</h2>
              </div>
              <Link className="text-link" href="/student/calendar">
                Calendar <ArrowRight />
              </Link>
            </div>
            <div className="class-list">
              <div className="class-item">
                <div className="date-box">
                  <strong>26</strong>
                  <span>SEP</span>
                </div>
                <div>
                  <strong>Financial Accounting</strong>
                  <span>Live class · 10:00 AM</span>
                </div>
                <button className="outline-button">Join class</button>
              </div>
              <div className="class-item">
                <div className="date-box">
                  <strong>29</strong>
                  <span>SEP</span>
                </div>
                <div>
                  <strong>Business Communication</strong>
                  <span>Live class · 2:00 PM</span>
                </div>
                <button className="outline-button">Set reminder</button>
              </div>
            </div>
          </section>
          <section className="dashboard-section">
            <div className="section-heading">
              <div>
                <div className="eyebrow">Your activity</div>
                <h2>Recent assignments</h2>
              </div>
              <Link className="text-link" href="/student/results">
                See results <ArrowRight />
              </Link>
            </div>
            <div className="assignment-list">
              <div className="assignment">
                <span className="assignment-status done">
                  <Check />
                </span>
                <div>
                  <strong>Business case analysis</strong>
                  <span>Submitted 2 days ago</span>
                </div>
                <b>86%</b>
              </div>
              <div className="assignment">
                <span className="assignment-status pending">
                  <Clock3 />
                </span>
                <div>
                  <strong>Marketing principles quiz</strong>
                  <span>Due 30 September 2026</span>
                </div>
                <b className="muted">Pending</b>
              </div>
            </div>
          </section>
        </div>
      </section>
    </>
  )
}
