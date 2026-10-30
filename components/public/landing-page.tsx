'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import '@/app/landing.css'

const PROGRAMS = [
  {
    title: "Bachelor's Degree Programs",
    text: 'Undergraduate study that builds deep subject knowledge and prepares students for professional careers.',
    href: '/programs/bachelor-of-business-administration',
    fill: '#08254A',
  },
  {
    title: 'Diploma Programs',
    text: 'Focused programs that combine academic learning with practical, job-ready skills.',
    href: '/programs/diploma-in-information-technology',
    fill: '#164A83',
  },
  {
    title: 'Short Courses & Professional Training',
    text: 'Flexible training for people who want to add or sharpen skills.',
    href: '/programs/professional-project-management',
    fill: '#0d3568',
  },
] as const

const LIFE = [
  { cap: 'Learning and collaboration', tall: true, fill: '#08254A', cx: 300, cy: 70 },
  { cap: 'Focused study', tall: false, fill: '#164A83', cx: 230, cy: 100 },
  { cap: 'Growing together', tall: false, fill: '#0d3568', cx: 160, cy: 130 },
] as const

function ArtPlaceholder({
  fill,
  cx,
  cy,
  tall,
  cap,
}: {
  fill: string
  cx: number
  cy: number
  tall?: boolean
  cap?: string
}) {
  return (
    <div
      className={`art${tall ? ' tall' : ''}`}
      role="img"
      aria-label={cap ?? 'Academic program'}
    >
      <svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="250" fill={fill} />
        <circle
          cx={cx}
          cy={cy}
          r="120"
          fill="none"
          stroke="#F58220"
          strokeWidth="3"
          opacity=".8"
        />
        <path
          d="M0 220 Q100 150 200 190 T400 160 V250 H0Z"
          fill="#fff"
          opacity=".08"
        />
      </svg>
      {cap ? <div className="cap">{cap}</div> : null}
    </div>
  )
}

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const year = new Date().getFullYear()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="ppc-landing" id="top">
      <header>
        <div className="wrap bar">
          <a className="brand" href="#top">
            <img
              src="/images/landing/logo.png"
              alt=""
              width={48}
              height={48}
            />
            <span>
              Puntland Premier
              <br />
              College
            </span>
          </a>
          <button
            type="button"
            className="menu"
            aria-expanded={menuOpen}
            aria-controls="nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            Menu
          </button>
          <nav id="nav" className={menuOpen ? 'open' : undefined} aria-label="Main">
            <ul>
              <li>
                <a href="#top" onClick={() => setMenuOpen(false)}>
                  Home
                </a>
              </li>
              <li>
                <a href="#about" onClick={() => setMenuOpen(false)}>
                  About
                </a>
              </li>
              <li>
                <a href="#programs" onClick={() => setMenuOpen(false)}>
                  Programs
                </a>
              </li>
              <li>
                <a href="#admissions" onClick={() => setMenuOpen(false)}>
                  Admissions
                </a>
              </li>
              <li>
                <a href="#life" onClick={() => setMenuOpen(false)}>
                  Student Life
                </a>
              </li>
              <li>
                <a href="#contact" onClick={() => setMenuOpen(false)}>
                  Contact
                </a>
              </li>
            </ul>
          </nav>
          <div className="actions">
            <Link className="sp link" href="/login">
              Student Portal
            </Link>
            <a className="btn btn-p" href="#admissions">
              Apply Now
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className="hero" aria-labelledby="h1">
          <div className="wrap">
            <div>
              <h1 id="h1">Build your future. Start here.</h1>
              <p>
                Puntland Premier College is committed to quality education, practical
                skills and the opportunities that follow. Study for a diploma, a
                bachelor&apos;s degree or a short professional course.
              </p>
              <div className="btns">
                <a className="btn btn-p" href="#programs">
                  Explore Programs
                </a>
                <a className="btn btn-s" href="#admissions">
                  Apply to PPC
                </a>
              </div>
            </div>
            <div className="seal">
              <img
                src="/images/landing/seal.png"
                alt="Puntland Premier College seal: an open book, pen nib and graduate figure under five stars"
                width={420}
                height={420}
              />
            </div>
          </div>
        </section>

        <section className="hl" aria-label="Academic offerings">
          <div className="wrap">
            <ul>
              <li>
                <b>Diploma Programs</b>
                <span>Focused, career-ready study</span>
              </li>
              <li>
                <b>Bachelor&apos;s Degrees</b>
                <span>Full undergraduate pathways</span>
              </li>
              <li>
                <b>Short Courses</b>
                <span>Professional skills training</span>
              </li>
              <li>
                <b>Student Learning Portal</b>
                <span>Courses and lessons online</span>
              </li>
            </ul>
          </div>
        </section>

        <section id="about" aria-labelledby="about-h">
          <div className="wrap split">
            <div>
              <h2 id="about-h">Education that leads somewhere.</h2>
              <p className="lead">
                PPC helps students build knowledge and practical skills for further
                study and professional life. This introduction is a placeholder for
                the college&apos;s official wording.
              </p>
              <a className="btn btn-s" href="#why">
                Learn more about PPC
              </a>
            </div>
            <div className="pillars">
              <div>
                <h3>Quality education</h3>
                <p>Structured teaching that supports students at every level of study.</p>
              </div>
              <div>
                <h3>Practical learning</h3>
                <p>Study that connects what is taught to what is done at work.</p>
              </div>
              <div>
                <h3>Skills development</h3>
                <p>Courses designed to build skills students can apply straight away.</p>
              </div>
              <div>
                <h3>Preparing for what&apos;s next</h3>
                <p>A foundation for further study and professional opportunities.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="programs" className="alt" aria-labelledby="prog-h">
          <div className="wrap">
            <div className="head">
              <h2 id="prog-h">Find the right level of study.</h2>
              <p className="lead">
                Program listings connect here once the official catalog is ready.
              </p>
            </div>
            <div className="grid3">
              {PROGRAMS.map((program, index) => (
                <article className="prog" key={program.title}>
                  <ArtPlaceholder
                    fill={program.fill}
                    cx={300 - index * 70}
                    cy={70 + index * 30}
                  />
                  <div className="body">
                    <h3>{program.title}</h3>
                    <p>{program.text}</p>
                    <Link className="link" href={program.href}>
                      Learn more
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="why" aria-labelledby="why-h">
          <div className="wrap">
            <h2 id="why-h">Why choose PPC.</h2>
            <div className="why">
              <div>
                <h3>Structured academic learning</h3>
                <p>
                  Courses are organized into clear programs so students always know
                  where they are.
                </p>
              </div>
              <div>
                <h3>Practical, skills-oriented study</h3>
                <p>Learning is aimed at skills that matter beyond the classroom.</p>
              </div>
              <div>
                <h3>Digital access to materials</h3>
                <p>
                  Enrolled students open their courses and lessons online, from any
                  device.
                </p>
              </div>
              <div>
                <h3>Support for continuous learning</h3>
                <p>
                  From short courses to degrees, there is a next step for every
                  learner.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="portal" className="portal" aria-labelledby="portal-h">
          <div className="wrap split">
            <div>
              <h2 id="portal-h">Your classroom, online.</h2>
              <p className="lead">
                The PPC Student Portal gives enrolled students one place to follow
                their studies.
              </p>
              <ul>
                <li>Access your enrolled courses</li>
                <li>Read published lessons and learning materials</li>
                <li>Track your progress through each lesson</li>
                <li>See your academic dashboard</li>
              </ul>
              <Link className="btn btn-p" href="/login">
                Access Student Portal
              </Link>
            </div>
            <div>
              <div
                className="mock"
                role="img"
                aria-label="Illustration of the student portal showing courses and lesson progress"
              >
                <div className="top">
                  <span>My courses</span>
                  <span>Dashboard</span>
                </div>
                <div className="row">
                  <b>Course title</b>
                  <div className="track">
                    <i style={{ width: '70%' }} />
                  </div>
                </div>
                <div className="row">
                  <b>Course title</b>
                  <div className="track">
                    <i style={{ width: '40%' }} />
                  </div>
                </div>
                <div className="row">
                  <b>Course title</b>
                  <div className="track">
                    <i style={{ width: '15%' }} />
                  </div>
                </div>
                <p className="note">Illustration only. Swap in a real portal screenshot.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="admissions" className="adm" aria-labelledby="adm-h">
          <div className="wrap">
            <div>
              <h2 id="adm-h">Begin your studies at PPC.</h2>
              <p>
                Tell us what you want to study and we will guide you through the next
                step.
              </p>
            </div>
            <div className="btns">
              <a className="btn btn-p" href="#contact">
                Start Your Application
              </a>
              <a className="btn btn-s" href="#contact">
                Contact PPC
              </a>
            </div>
          </div>
        </section>

        <section id="life" aria-labelledby="life-h">
          <div className="wrap">
            <h2 id="life-h">Learning, together.</h2>
            <div className="life">
              {LIFE.map((item) => (
                <ArtPlaceholder
                  key={item.cap}
                  fill={item.fill}
                  cx={item.cx}
                  cy={item.cy}
                  tall={item.tall}
                  cap={item.cap}
                />
              ))}
            </div>
          </div>
        </section>

        <section id="contact" className="alt" aria-labelledby="c-h">
          <div className="wrap contact">
            <div>
              <h2 id="c-h">Talk to PPC.</h2>
              <p className="lead">
                Questions about programs or admissions? Reach out and the college will
                respond.
              </p>
              <a className="btn btn-p" href="#contact">
                Contact PPC
              </a>
            </div>
            <dl>
              <dt>College</dt>
              <dd>Puntland Premier College (PPC)</dd>
              <dt>Phone, email, address</dt>
              <dd>Add verified contact details when available.</dd>
            </dl>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <div className="cols">
            <div>
              <a className="brand" href="#top">
                <img
                  src="/images/landing/logo-mark.png"
                  alt=""
                  width={48}
                  height={48}
                />
                <span>Puntland Premier College</span>
              </a>
              <p>Build your future. Start here.</p>
            </div>
            <div>
              <h3>Explore</h3>
              <ul>
                <li>
                  <a href="#about">About</a>
                </li>
                <li>
                  <a href="#why">Why PPC</a>
                </li>
                <li>
                  <a href="#life">Student Life</a>
                </li>
                <li>
                  <a href="#contact">Contact</a>
                </li>
              </ul>
            </div>
            <div>
              <h3>Programs</h3>
              <ul>
                <li>
                  <a href="#programs">Bachelor&apos;s Degrees</a>
                </li>
                <li>
                  <a href="#programs">Diplomas</a>
                </li>
                <li>
                  <a href="#programs">Short Courses</a>
                </li>
              </ul>
            </div>
            <div>
              <h3>Students</h3>
              <ul>
                <li>
                  <Link href="/login">Student Portal</Link>
                </li>
                <li>
                  <a href="#admissions">Admissions</a>
                </li>
              </ul>
            </div>
          </div>
          <p className="copy">
            &copy; {year} Puntland Premier College. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  )
}
