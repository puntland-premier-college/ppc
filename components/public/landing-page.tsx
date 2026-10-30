'use client'

import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { SiteHeader } from '@/components/public/site-header'

import '@/app/landing.css'

const HIGHLIGHTS = [
  { title: 'Diploma Programs', text: 'Focused, career-ready study' },
  { title: "Bachelor's Degrees", text: 'Full undergraduate pathways' },
  { title: 'Short Courses', text: 'Professional skills training' },
  { title: 'Student Learning Portal', text: 'Courses and lessons online' },
] as const

const PILLARS = [
  {
    title: 'Quality education',
    text: 'Structured teaching that supports students at every level of study.',
  },
  {
    title: 'Practical learning',
    text: 'Study that connects what is taught to what is done at work.',
  },
  {
    title: 'Skills development',
    text: 'Courses designed to build skills students can apply straight away.',
  },
  {
    title: "Preparing for what's next",
    text: 'A foundation for further study and professional opportunities.',
  },
] as const

const PROGRAMS = [
  {
    title: "Bachelor's Degree Programs",
    text: 'Undergraduate study that builds deep subject knowledge and prepares students for professional careers.',
    href: '/programs/bachelor-of-business-administration',
    image: '/images/landing/program-bachelor.jpg',
    alt: "Bachelor's Degree Programs banner",
  },
  {
    title: 'Diploma Programs',
    text: 'Focused programs that combine academic learning with practical, job-ready skills.',
    href: '/programs/diploma-in-information-technology',
    image: '/images/landing/program-diploma.jpg',
    alt: 'Diploma Programs banner',
  },
  {
    title: 'Short Courses & Professional Training',
    text: 'Flexible training for people who want to add or sharpen skills.',
    href: '/programs/professional-project-management',
    image: '/images/landing/program-short-courses.jpg',
    alt: 'Short Courses and Professional Training banner',
  },
] as const

const WHY = [
  {
    title: 'Structured academic learning',
    text: 'Courses are organized into clear programs so students always know where they are.',
  },
  {
    title: 'Practical, skills-oriented study',
    text: 'Learning is aimed at skills that matter beyond the classroom.',
  },
  {
    title: 'Digital access to materials',
    text: 'Enrolled students open their courses and lessons online, from any device.',
  },
  {
    title: 'Support for continuous learning',
    text: 'From short courses to degrees, there is a next step for every learner.',
  },
] as const

const PORTAL_POINTS = [
  'Access your enrolled courses',
  'Read published lessons and learning materials',
  'Track your progress through each lesson',
  'See your academic dashboard',
] as const

const PORTAL_PROGRESS = [70, 40, 15] as const

const LIFE = [
  { cap: 'Learning and collaboration', tall: true, fill: '#08254A', cx: 300, cy: 70 },
  { cap: 'Focused study', tall: false, fill: '#164A83', cx: 230, cy: 100 },
  { cap: 'Growing together', tall: false, fill: '#0d3568', cx: 160, cy: 130 },
] as const

const FOOTER = {
  Explore: [
    { href: '#about', label: 'About' },
    { href: '#why', label: 'Why PPC' },
    { href: '#life', label: 'Student Life' },
    { href: '#contact', label: 'Contact' },
  ],
  Programs: [
    { href: '#programs', label: "Bachelor's Degrees" },
    { href: '#programs', label: 'Diplomas' },
    { href: '#programs', label: 'Short Courses' },
  ],
  Students: [
    { href: '/login', label: 'Student Portal' },
    { href: '/#admissions', label: 'Admissions' },
  ],
} as const

function NavLink({
  href,
  children,
  className,
}: {
  href: string
  children: ReactNode
  className?: string
}) {
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  )
}

export function LandingPage() {
  return (
    <div className="ppc-landing" data-theme="light" id="top">
      <SiteHeader />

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
                <NavLink className="btn btn-p" href="#programs">
                  Explore Programs
                </NavLink>
                <NavLink className="btn btn-s" href="#contact">
                  Contact PPC
                </NavLink>
              </div>
            </div>
            <div className="seal">
              <Image
                src="/images/landing/seal.png"
                alt="Puntland Premier College seal"
                width={420}
                height={420}
                priority
              />
            </div>
          </div>
        </section>

        <section className="hl" aria-label="Academic offerings">
          <div className="wrap">
            <ul>
              {HIGHLIGHTS.map((item) => (
                <li key={item.title}>
                  <b>{item.title}</b>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="about" aria-labelledby="about-h">
          <div className="wrap split">
            <div>
              <h2 id="about-h">Education that leads somewhere.</h2>
              <p className="lead">
                PPC helps students build knowledge and practical skills for further
                study and professional life.
              </p>
              <NavLink className="btn btn-s" href="#why">
                Learn more about PPC
              </NavLink>
            </div>
            <div className="pillars">
              {PILLARS.map((item) => (
                <div key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="programs" className="alt" aria-labelledby="prog-h">
          <div className="wrap">
            <div className="head">
              <h2 id="prog-h">Find the right level of study.</h2>
              <p className="lead">Choose the pathway that matches your goals.</p>
            </div>
            <div className="grid3">
              {PROGRAMS.map((program) => (
                <article className="prog" key={program.title}>
                  <div className="art">
                    <Image
                      src={program.image}
                      alt={program.alt}
                      fill
                      sizes="(max-width: 900px) 100vw, 33vw"
                    />
                  </div>
                  <div className="body">
                    <h3>{program.title}</h3>
                    <p>{program.text}</p>
                    <NavLink className="link" href={program.href}>
                      Learn more
                    </NavLink>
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
              {WHY.map((item) => (
                <div key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              ))}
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
                {PORTAL_POINTS.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <NavLink className="btn btn-p" href="/login">
                Access Student Portal
              </NavLink>
            </div>
            <div>
              <div
                className="mock"
                role="img"
                aria-label="Student portal progress illustration"
              >
                <div className="top">
                  <span>My courses</span>
                  <span>Dashboard</span>
                </div>
                {PORTAL_PROGRESS.map((width) => (
                  <div className="row" key={width}>
                    <b>Course title</b>
                    <div className="track">
                      <i style={{ width: `${width}%` }} />
                    </div>
                  </div>
                ))}
                <p className="note">Illustration only.</p>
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
              <NavLink className="btn btn-p" href="#contact">
                Contact PPC
              </NavLink>
            </div>
          </div>
        </section>

        <section id="life" aria-labelledby="life-h">
          <div className="wrap">
            <h2 id="life-h">Learning, together.</h2>
            <div className="life">
              {LIFE.map((item) => (
                <div
                  key={item.cap}
                  className={`art${item.tall ? ' tall' : ''}`}
                  role="img"
                  aria-label={item.cap}
                >
                  <svg
                    viewBox="0 0 400 250"
                    preserveAspectRatio="xMidYMid slice"
                    aria-hidden="true"
                  >
                    <rect width="400" height="250" fill={item.fill} />
                    <circle
                      cx={item.cx}
                      cy={item.cy}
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
                  <div className="cap">{item.cap}</div>
                </div>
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
              <NavLink className="btn btn-p" href="#contact">
                Contact PPC
              </NavLink>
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
              <NavLink className="brand" href="#top">
                <Image
                  src="/images/landing/logo-mark.png"
                  alt=""
                  width={48}
                  height={48}
                />
                <span>Puntland Premier College</span>
              </NavLink>
              <p>Build your future. Start here.</p>
            </div>
            {Object.entries(FOOTER).map(([heading, links]) => (
              <div key={heading}>
                <h3>{heading}</h3>
                <ul>
                  {links.map((link) => (
                    <li key={`${heading}-${link.label}`}>
                      <NavLink href={link.href}>{link.label}</NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="copy">
            &copy; {new Date().getFullYear()} Puntland Premier College. All rights
            reserved.
          </p>
        </div>
      </footer>
    </div>
  )
}
